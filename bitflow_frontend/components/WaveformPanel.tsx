/**
 * components/WaveformPanel.tsx — the waveform viewer: zoom, cursor, markers, search and the order of the rows. What a row
 * looks like is in components/waveform/rows.tsx, the bars above in Bars.tsx, and two ready-made views in views.tsx.
 *
 * - At zoom 1 the whole trace fits the panel: a ResizeObserver measures it, when it opens and when its size changes.
 * - The wheel zooms around the point under the cursor. The listener is native (not passive, so the page doesn't scroll)
 *   and reads refs, and the scroll position is set after the new width has been drawn.
 * - Moving the mouse redraws nothing but the values beside the names: the cursor line and its time are written straight
 *   to the page, and the paths, grid and ticks only depend on the size and the zoom.
 */
"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { niceTimeStep, parseVcd, type ParsedVcd, type VcdSignal } from "@/lib/vcd-parser";
import { downloadBlob } from "@/lib/api";
import { toCsv, valueAt as getValueAtTime } from "@/lib/plot";
import { diffRuns, inScope, matchRanges, nextAnyChange, nextChange, nextMatch, parseQuery, scopesOf, signalFor, splitBus } from "@/lib/wave-nav";
import { FROM_SIM_KEY, fromVcd, nsPerUnit } from "@/lib/studio/wave";
import { type DecoderSpec, type Frame, PRIMARY, autoBitTime, runDecoder } from "@/lib/protocol-decode";
import { type Radix, defaultRadix, formatWithRadix } from "@/lib/radix";
import { rowKeys, visibleRows } from "@/lib/waveform-svg";
import type { SimulateResponse } from "@/lib/types";
import { usePrefs } from "@/hooks/usePrefs";
import { WAVE_HEX } from "@/lib/prefs";
import { DebugBar, MARKER_COLOR, PanelHeader } from "@/components/waveform/Bars";
import { DecodePanel, EmptyState, FRAME_COLOR, PLOT_H, render1bit, renderBus, renderLine, ROW_H, SignalLabel, XyPlot } from "@/components/waveform/rows";

// ─────────────────────────────────────────────────────────────────────────────
// Layout constants
// ─────────────────────────────────────────────────────────────────────────────

const LABEL_W   = 136;   // px — fixed label column width (sticky left)
const AXIS_H    = 26;    // px — time axis band above row 0
const PAD_RIGHT = 32;    // px — breathing room after the last timestamp

const MIN_ZOOM  = 0.15;  // 15% of fit-to-width — compact overview
const MAX_ZOOM  = 60;    // 60× fit-to-width — extreme close-up

// ─────────────────────────────────────────────────────────────────────────────
// Internal types
// ─────────────────────────────────────────────────────────────────────────────

interface WaveformPanelProps {
  parsedVcd : ParsedVcd;
  /** The run it came from — enables the VCD download button. */
  result?   : SimulateResponse;
  /** Time ranges to shade red (e.g. where "yours" differs from "expected"). */
  highlights?: { from: number; to: number }[];
  /** Keep hidden rows, order, radix and markers across re-runs (which remount the panel) under this key. */
  viewKey?: string;
  /** "Where is this driven?" on a signal: the page opens the line that assigns it (Sandbox). */
  onReveal?: (name: string, scope: string) => void;
  /** Put marker A at this time and scroll to it; a new object each time, so the same time can be sent twice. */
  markAt?: { time: number };
}

interface SavedView {
  hidden  : string[];
  order   : string[];
  radixMap: Record<string, Radix>;
  markers : { a: number | null; b: number | null };
  plotMap : Record<string, boolean>;
  decoder?: DecoderSpec | null;
}
// ponytail: in-memory only, so views reset on reload; move to sessionStorage if people ask.
const savedViews = new Map<string, SavedView>();
// The last dump each page showed, so the next run can be compared with it.
const lastRuns = new Map<string, ParsedVcd>();
/** The view a page's waveform panel last showed (row order, hidden rows, radix, markers): for the lab report. */
export const getSavedView = (viewKey: string): SavedView | undefined => savedViews.get(viewKey);

/** Captured on every mouse-move; drives the label-column value badges. */
interface HoverInfo {
  time   : number;
  values : Record<string, string>;   // signalId → raw VCD value string
}

// ─────────────────────────────────────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────────────────────────────────────

export default function WaveformPanel({ parsedVcd, result, highlights, viewKey, onReveal, markAt }: WaveformPanelProps) {
  const saved = viewKey ? savedViews.get(viewKey) : undefined;
  const [{ waveColor }] = usePrefs();

  // ── Debugging: an opened VCD file, the previous run, the scope shown, buses expanded into bits ──
  const [imported, setImported] = useState<{ name: string; vcd: ParsedVcd } | null>(null);
  const [prevRun, setPrevRun] = useState<ParsedVcd | null>(null);
  const [compareOn, setCompareOn] = useState(false);
  useEffect(() => {
    if (!viewKey) return;
    const last = lastRuns.get(viewKey);
    if (last && last !== parsedVcd) setPrevRun(last);
    lastRuns.set(viewKey, parsedVcd);
  }, [viewKey, parsedVcd]);
  const vcd = imported?.vcd ?? parsedVcd;
  const [scopeSel, setScopeSel] = useState<string | null>(null);
  const [expandMap, setExpandMap] = useState<Record<string, boolean>>({});
  const scopes = useMemo(() => scopesOf(vcd.signals), [vcd]);
  const sigKey = (sg: VcdSignal) => `${sg.scope ?? ""}.${sg.name}`;
  const signals = useMemo<VcdSignal[]>(
    () => inScope(vcd.signals, scopeSel).flatMap((sg) => (sg.width > 1 && expandMap[sigKey(sg)] ? [sg, ...splitBus(sg)] : [sg])),
    [vcd, scopeSel, expandMap],
  );
  const { maxTime, timescale } = vcd;
  const handleExpand = useCallback((sg: VcdSignal) => setExpandMap((m) => ({ ...m, [sigKey(sg)]: !m[sigKey(sg)] })), []);
  const diff = useMemo(() => (compareOn && prevRun && !imported ? diffRuns(vcd, prevRun) : null), [compareOn, prevRun, imported, vcd]);
  const differing = useMemo(() => new Set(diff?.signals ?? []), [diff]);
  const shaded = diff ? [...(highlights ?? []), ...diff.ranges] : highlights;
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [findText, setFindText] = useState("");
  const openVcd = useCallback(async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 32 * 1024 * 1024) { window.alert("That file is over 32 MB: dump fewer signals or a shorter time."); return; }
    const parsed = parseVcd(await file.text());
    if (!parsed.signals.length) { window.alert(`${file.name} has no signals: is it a VCD file?`); return; }
    setImported({ name: file.name, vcd: parsed });
    setScopeSel(null);
  }, []);

  // ── Refs ──────────────────────────────────────────────────────────────────

  /**
   * scrollRef: the horizontally-scrollable chart area.
   * Wheel listener is attached here; mouse coords are measured against it.
   */
  const scrollRef = useRef<HTMLDivElement>(null);

  /**
   * cursorLineRef / cursorLabelRef: updated via direct DOM writes inside
   * handleMouseMove so the cursor moves at 0-latency without React re-renders.
   */
  const cursorLineRef  = useRef<SVGLineElement>(null);
  const cursorLabelRef = useRef<SVGTextElement>(null);

  /**
   * Shadowed state values for stable event-handler closures.
   * The wheel listener is registered once; it reads these refs so it always
   * sees the latest values without being re-created on every render.
   */
  const zoomRef        = useRef(1.0);
  const basePpuRef     = useRef(4);     // basePxPerUnit shadow
  const pxPerUnitRef   = useRef(4);     // pxPerUnit shadow (ppu = base × zoom)
  const chartWRef      = useRef(0);     // chartW shadow
  const maxTimeRef     = useRef(maxTime);

  /**
   * pendingScrollRef: the wheel handler computes the desired scrollLeft for the
   * new zoom level and stores it here.  A useEffect that depends on [zoom]
   * applies it after React has re-rendered (and the SVG has the new width).
   */
  const pendingScrollRef = useRef<number | null>(null);

  /**
   * labelScrollRef: the vertically-scrollable label column.
   * Its scrollTop is kept in sync with scrollRef's scrollTop bidirectionally
   * so both columns always show the same vertical slice of signals.
   */
  const labelScrollRef = useRef<HTMLDivElement>(null);

  // ── State ─────────────────────────────────────────────────────────────────

  const [isOpen,         setIsOpen]         = useState(true);
  const [zoom,           setZoom]           = useState(1.0);
  const [containerWidth, setContainerWidth] = useState(0);
  const [hoverInfo,      setHoverInfo]      = useState<HoverInfo | null>(null);

  // ── Signal search state ────────────────────────────────────────────────────

  /**
   * searchQuery: raw string from the search input.
   * Empty string = no filter active (all signals fully visible).
   * Deliberately NOT in waveformElements useMemo deps — the SVG geometry
   * doesn't change when filtering, only the label opacity.
   */
  const [searchQuery,    setSearchQuery]    = useState<string>("");

  /**
   * dimmedIds: Set of signal IDs whose label and SVG row should be dimmed.
   * Computed with useMemo — runs only when query or signals change.
   *
   * MATCHING RULE — word-segment prefix:
   *   Split the signal name on underscores, then check if any segment
   *   STARTS WITH the query (not contains).  This means:
   *     query "a"     → matches "a", "addr", "a_out" but NOT "carry", "data"
   *     query "cl"    → matches "clk", "clk_en" but NOT "rclk"
   *     query "carry" → matches "carry", "carry_out"
   *   This matches the mental model of HDL signal naming conventions.
   */
  const dimmedIds = useMemo<Set<string>>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return new Set<string>();

    const matches = (name: string): boolean => {
      const lower = name.toLowerCase();
      // Direct prefix match on the full name
      if (lower.startsWith(q)) return true;
      // Prefix match on any underscore-separated word segment
      return lower.split("_").some((seg) => seg.startsWith(q));
    };

    return new Set(
      signals
        .filter((s) => !matches(s.name))
        .map((s) => s.id),
    );
  }, [searchQuery, signals]);

  /**
   * hidden / order: row keys — the signal name, plus "#n" for its n-th repeat
   * (a testbench and its DUT can both have "count"). Unlike VCD id codes these
   * survive a re-run. Hidden rows are left out; dragged rows follow `order`,
   * and signals not in it keep their VCD order after the ordered ones.
   */
  const [hidden, setHidden] = useState<string[]>(saved?.hidden ?? []);
  const [order,  setOrder]  = useState<string[]>(saved?.order ?? []);

  const rowKey = useMemo(() => rowKeys(signals), [signals]);
  const visibleSignals = useMemo<VcdSignal[]>(() => visibleRows(signals, hidden, order, rowKey), [signals, hidden, order, rowKey]);

  const hiddenCount = signals.filter((s) => hidden.includes(rowKey.get(s.id)!)).length;
  const handleHide  = useCallback((key: string) => setHidden((h) => [...h, key]), []);
  const handleMove  = useCallback((from: string, to: string) => {
    const names = visibleSignals.map((s) => rowKey.get(s.id)!).filter((n) => n !== from);
    names.splice(names.indexOf(to), 0, from);
    setOrder(names);
  }, [visibleSignals, rowKey]);

  /**
   * displaySignals: the ordered list of signals actually rendered.
   *
   * When search is active (dimmedIds is non-empty):
   *   → matching signals first (in their original relative order)
   *   → dimmed signals after (in their original relative order)
   *
   * When search is cleared:
   *   → original VCD order restored exactly
   *
   * This array drives BOTH the label column AND the SVG waveform rows so
   * they always stay in sync.  The original `signals` array from parsedVcd
   * is never mutated.
   */
  const displaySignals = useMemo<VcdSignal[]>(() => {
    if (dimmedIds.size === 0) return visibleSignals;   // no query → current order
    const matched  = visibleSignals.filter((s) => !dimmedIds.has(s.id));
    const unmatched = visibleSignals.filter((s) =>  dimmedIds.has(s.id));
    return [...matched, ...unmatched];
  }, [visibleSignals, dimmedIds]);

  // ── Radix state ────────────────────────────────────────────────────────────

  /**
   * radixMap: per-signal display radix, keyed by row key (see hidden / order).
   * Missing entry → defaultRadix(sig.width).
   * Only buses (width > 1) use dec/hex; 1-bit signals always show "0"/"1".
   *
   * Deliberately separate from waveformElements memo — radix only affects
   * the label column (SignalLabel), not the SVG path geometry.
   */
  const [radixMap,       setRadixMap]       = useState<Record<string, Radix>>(saved?.radixMap ?? {});

  /**
   * handleRadixChange: stable callback passed to each SignalLabel.
   * Only updates the single entry for the changed signal — all other
   * SignalLabel instances are unaffected (React.memo guards them).
   */
  const handleRadixChange = useCallback((key: string, radix: Radix) => {
    setRadixMap((prev) => ({ ...prev, [key]: radix }));
  }, []);

  /** plotMap: buses drawn as a line plot (PLOT_H rows), keyed by row key. */
  const [plotMap, setPlotMap] = useState<Record<string, boolean>>(saved?.plotMap ?? {});
  const handlePlotToggle = useCallback((key: string) => setPlotMap((p) => ({ ...p, [key]: !p[key] })), []);
  const isSigned = useCallback(
    (s: VcdSignal) => (radixMap[rowKey.get(s.id)!] ?? defaultRadix(s.width)) === "sdec",
    [radixMap, rowKey],
  );

  /** rowTops[i]: y of row i's top edge in the SVG; the last entry is the bottom of the last row. */
  const rowTops = useMemo(() => {
    const tops = [AXIS_H];
    for (const s of displaySignals) tops.push(tops[tops.length - 1] + (s.width > 1 && plotMap[rowKey.get(s.id)!] ? PLOT_H : ROW_H));
    return tops;
  }, [displaySignals, plotMap, rowKey]);
  const [xyOpen, setXyOpen] = useState(false);
  const [decodeOpen, setDecodeOpen] = useState(false);
  const [decoder, setDecoder] = useState<DecoderSpec | null>(saved?.decoder ?? null);
  const byKey = useMemo(() => new Map(signals.map((s) => [rowKey.get(s.id)!, s])), [signals, rowKey]);
  const oneBitKeys = useMemo(() => signals.filter((s) => s.width === 1).map((s) => rowKey.get(s.id)!), [signals, rowKey]);
  const frames = useMemo(() => (decoder ? runDecoder(decoder, (k) => byKey.get(k)) : null), [decoder, byKey]);
  const svgRef = useRef<SVGSVGElement>(null);

  // ── Derived geometry ──────────────────────────────────────────────────────

  /**
   * basePxPerUnit: makes the complete trace fill the container at zoom=1.
   * Recomputed only when the container resizes or a new VCD is loaded.
   */
  const basePxPerUnit = useMemo(() => {
    if (containerWidth <= PAD_RIGHT || maxTime <= 0) return 4;
    return (containerWidth - PAD_RIGHT) / maxTime;
  }, [containerWidth, maxTime]);

  const pxPerUnit = basePxPerUnit * zoom;
  const chartW    = Math.max(maxTime * pxPerUnit + PAD_RIGHT, containerWidth);
  const svgH      = rowTops[rowTops.length - 1];

  // Keep all shadowed refs current after every render
  useEffect(() => { zoomRef.current      = zoom;         }, [zoom]);
  useEffect(() => { basePpuRef.current   = basePxPerUnit; }, [basePxPerUnit]);
  useEffect(() => { pxPerUnitRef.current = pxPerUnit;    }, [pxPerUnit]);
  useEffect(() => { chartWRef.current    = chartW;       }, [chartW]);
  useEffect(() => { maxTimeRef.current   = maxTime;      }, [maxTime]);

  // ── Apply deferred scroll after zoom re-render ────────────────────────────

  /**
   * The wheel handler stores the target scrollLeft in pendingScrollRef.
   * This effect applies it once the DOM has updated with the new SVG dimensions,
   * preventing the scroll from being clamped to the old (smaller) chart width.
   */
  useEffect(() => {
    if (pendingScrollRef.current !== null && scrollRef.current) {
      scrollRef.current.scrollLeft = Math.max(0, pendingScrollRef.current);
      pendingScrollRef.current = null;
    }
  }, [zoom]);

  // ── ResizeObserver — auto fit-to-width ────────────────────────────────────

  /**
   * Attached to the chart area div.  Fires immediately on mount (and whenever
   * isOpen toggles from false→true, causing the div to re-appear in the DOM).
   * Sets containerWidth, which recalculates basePxPerUnit.
   *
   * Dependency: [isOpen] — the observed element is conditionally rendered,
   * so we re-run the effect when it appears/disappears.
   */
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0;
      if (w > 0) setContainerWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [isOpen]);

  // ── Wheel zoom — native listener (passive:false) ──────────────────────────

  /**
   * Why native listener instead of React's onWheel?
   * React synthetic events are always passive in React 17+, so preventDefault
   * is ignored.  We need preventDefault to stop the page from scrolling
   * vertically while zooming horizontally.
   *
   * The handler reads only refs — no stale closures, no re-registration on zoom.
   * Dependency: [isOpen] — re-attach when the chart area enters the DOM.
   */
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();

      const factor      = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      const currentZoom = zoomRef.current;
      const newZoom     = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, currentZoom * factor));
      if (Math.abs(newZoom - currentZoom) < 0.0005) return;

      // Identify the VCD time under the cursor so we can keep it fixed.
      const rect         = el.getBoundingClientRect();
      const screenX      = e.clientX - rect.left;                    // px from container left edge
      const contentX     = screenX + el.scrollLeft;                  // px in SVG coordinate space
      const timeAtCursor = contentX / (basePpuRef.current * currentZoom);

      // Compute where that same time should be after zoom and back-calculate scrollLeft.
      const newPpu       = basePpuRef.current * newZoom;
      pendingScrollRef.current = timeAtCursor * newPpu - screenX;

      // Update zoom ref synchronously so rapid wheel events read the latest value.
      zoomRef.current = newZoom;
      setZoom(newZoom);
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [isOpen]);

  // ── Mouse move — cursor + signal inspection ───────────────────────────────

  /**
   * handleMouseMove is stable across zoom changes because it reads geometry
   * from refs (pxPerUnitRef, chartWRef, maxTimeRef) rather than closed-over
   * state variables.  It's only recreated when signals/maxTime change —
   * i.e. when a new simulation result arrives.
   *
   * Two-track update strategy:
   *   TRACK A — direct DOM writes (cursor line + time label): zero React cost.
   *   TRACK B — setState (hoverInfo): one batched re-render, only label column.
   */
  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const el = scrollRef.current;
      if (!el) return;

      const ppu   = pxPerUnitRef.current;
      const cw    = chartWRef.current;
      const tMax  = maxTimeRef.current;
      if (ppu <= 0) return;

      // Convert screen position to SVG content coordinate
      const rect     = el.getBoundingClientRect();
      const contentX = e.clientX - rect.left + el.scrollLeft;
      const time     = Math.max(0, Math.min(tMax, contentX / ppu));

      // ── TRACK A: direct DOM updates (no React re-render) ─────────────────

      if (cursorLineRef.current) {
        cursorLineRef.current.setAttribute("x1", String(contentX));
        cursorLineRef.current.setAttribute("x2", String(contentX));
        cursorLineRef.current.style.visibility = "visible";
      }
      if (cursorLabelRef.current) {
        // Flip label anchor when near the right edge to avoid overflow
        const nearRight = contentX > cw - 72;
        cursorLabelRef.current.setAttribute(
          "x", String(nearRight ? contentX - 5 : contentX + 5),
        );
        cursorLabelRef.current.setAttribute(
          "text-anchor", nearRight ? "end" : "start",
        );
        cursorLabelRef.current.textContent = `${Math.round(time)}`;
        cursorLabelRef.current.style.visibility = "visible";
      }

      // ── TRACK B: React state (label column value badges) ──────────────────

      const values: Record<string, string> = {};
      for (const sig of signals) {
        const v = getValueAtTime(sig.changes, time);
        if (v !== null) values[sig.id] = v;
      }
      setHoverInfo({ time, values });
    },
    [signals],   // stable across zoom/resize — geometry via refs
  );

  const handleMouseLeave = useCallback(() => {
    if (cursorLineRef.current)  cursorLineRef.current.style.visibility  = "hidden";
    if (cursorLabelRef.current) cursorLabelRef.current.style.visibility = "hidden";
    setHoverInfo(null);
  }, []);

  // ── Pinned markers: click sets A, shift-click sets B ──────────────────────

  const [markers, setMarkers] = useState<SavedView["markers"]>(saved?.markers ?? { a: null, b: null });

  useEffect(() => {
    if (viewKey) savedViews.set(viewKey, { hidden, order, radixMap, markers, plotMap, decoder });
  }, [viewKey, hidden, order, radixMap, markers, plotMap, decoder]);

  /** Put marker A at t and scroll it into view. */
  const goTo = useCallback((t: number | null) => {
    if (t === null) return;
    setMarkers((m) => ({ ...m, a: t }));
    const el = scrollRef.current;
    if (el) el.scrollLeft = Math.max(0, t * pxPerUnitRef.current - el.clientWidth / 3);
  }, []);
  useEffect(() => { if (markAt) goTo(markAt.time); }, [markAt, goTo]);
  const query = useMemo(() => (findText.trim() ? parseQuery(findText) : null), [findText]);
  const findSig = query && typeof query !== "string" ? signalFor(signals, query.name) : undefined;
  const findRanges = useMemo(() => (query && typeof query !== "string" && findSig ? matchRanges(findSig, query, maxTime) : []), [query, findSig, maxTime]);
  const findError = !query ? null : typeof query === "string" ? query : !findSig ? `No signal called ${query.name}` : findRanges.length ? null : "No match";
  const findStep = (dir: 1 | -1) => goTo(nextMatch(findRanges, markers.a ?? (dir === 1 ? -1 : maxTime + 1), dir));
  const edgeStep = (dir: 1 | -1) => {
    const t = markers.a ?? (dir === 1 ? -1 : maxTime + 1);
    const sel = selectedKey ? byKey.get(selectedKey) : undefined;
    goTo(sel ? nextChange(sel, t, dir) : nextAnyChange(visibleSignals, t, dir));
  };
  const jumpTo = useCallback((f: Frame) => {
    setMarkers((m) => ({ ...m, a: Math.round(f.start) }));
    const el = scrollRef.current;
    if (el) el.scrollLeft = Math.max(0, f.start * pxPerUnitRef.current - el.clientWidth / 3);
  }, []);

  const handleClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const el  = scrollRef.current;
    const ppu = pxPerUnitRef.current;
    if (!el || ppu <= 0) return;
    const rect = el.getBoundingClientRect();
    const t    = Math.round(Math.max(0, Math.min(maxTimeRef.current, (e.clientX - rect.left + el.scrollLeft) / ppu)));
    setMarkers((m) => (e.shiftKey ? { ...m, b: t } : { ...m, a: t }));
  }, []);

  /** "40ns" when the timescale is 1<unit>, else "40 × 10ps". */
  const unit  = /^1\s*([a-z]+)$/i.exec(timescale.trim())?.[1];
  const fmtDt = (dt: number) => (unit ? `${dt}${unit}` : `${dt} × ${timescale}`);

  // ── Memoised SVG geometry ─────────────────────────────────────────────────

  /**
   * Waveform paths: recomputed on geometry changes (zoom, resize, new VCD)
   * AND on radix changes (radixMap) — because renderBus embeds the formatted
   * label text directly in the SVG.  Radix changes are rare user interactions
   * (not continuous like mouse-move), so the recompute cost is negligible.
   *
   * Search dimming: dimmedIds is still NOT in this memo's deps.
   * The dimming wrapper memo below handles that without touching geometry.
   */
  const waveformElements = useMemo(
    () =>
      displaySignals.map((sig, ri) => {
        const key   = rowKey.get(sig.id)!;
        const radix = radixMap[key] ?? defaultRadix(sig.width);
        if (sig.width === 1) return render1bit(sig, rowTops[ri], pxPerUnit, chartW);
        return plotMap[key]
          ? renderLine(sig, rowTops[ri], pxPerUnit, chartW, radix === "sdec")
          : renderBus(sig, rowTops[ri], pxPerUnit, chartW, radix);
      }),
    [displaySignals, pxPerUnit, chartW, radixMap, rowKey, rowTops, plotMap],
  );

  /**
   * dimmedWaveformElements: applies search-driven opacity as a <g> wrapper.
   * This memo depends on dimmedIds (changes with search) but NOT on
   * pxPerUnit/chartW — the expensive path computation is already done above.
   * React sees only a changed `opacity` attribute, not a new subtree.
   */
  const dimmedWaveformElements = useMemo(
    () =>
      waveformElements.map((el, ri) => {
        const sig   = displaySignals[ri];
        const isDim = dimmedIds.has(sig.id);
        return (
          <g key={sig.id} opacity={isDim ? 0.15 : 1} style={{ transition: "opacity 0.1s" }}>
            {el}
          </g>
        );
      }),
    [waveformElements, dimmedIds, displaySignals],
  );

  const decodeOverlay = useMemo(() => {
    if (!decoder || !Array.isArray(frames)) return null;
    const key = decoder.signals[PRIMARY[decoder.kind]] || Object.values(decoder.signals).find(Boolean);
    const ri = displaySignals.findIndex((sg) => rowKey.get(sg.id) === key);
    if (ri < 0) return null;
    const y0 = rowTops[ri], h = rowTops[ri + 1] - y0;
    return (
      <g pointerEvents="none" fontFamily="monospace" fontSize={9}>
        {frames.map((f, i) => {
          const x = f.start * pxPerUnit, w = Math.max(2, (f.end - f.start) * pxPerUnit), c = FRAME_COLOR[f.kind];
          const fit = Math.floor((w - 6) / 5.5);
          return (
            <g key={i}>
              <rect x={x} y={y0 + 3} width={w} height={h - 6} rx={2} fill={c} fillOpacity={0.12} stroke={c} strokeOpacity={0.55} />
              {f.kind === "start" || f.kind === "stop"
                ? <text x={x + 3} y={y0 + 11} fill={c}>{f.label}</text>
                : fit >= 2 && <text x={x + w / 2} y={y0 + h / 2 + 3} fill={c} textAnchor="middle">{f.label.length > fit ? `${f.label.slice(0, fit - 1)}…` : f.label}</text>}
            </g>
          );
        })}
      </g>
    );
  }, [decoder, frames, displaySignals, rowKey, rowTops, pxPerUnit]);

  /**
   * Grid infrastructure: tick lines, tick labels, row dividers.
   * Same dependency set as waveforms.
   */
  const gridElements = useMemo(() => {
    const xOf  = (t: number) => t * pxPerUnit;
    const step = niceTimeStep(maxTime);
    const ticks: number[] = [];
    for (let i = 0; i * step <= maxTime; i++) ticks.push(Number((i * step).toPrecision(12)));

    const tickLines = ticks.map((t) => (
      <line
        key={`tl-${t}`}
        x1={xOf(t)} y1={AXIS_H}
        x2={xOf(t)} y2={svgH}
        stroke="#13141a" strokeWidth={1}
      />
    ));

    const tickLabels = ticks.map((t) => (
      <g key={`tla-${t}`}>
        <line
          x1={xOf(t)} y1={AXIS_H - 5}
          x2={xOf(t)} y2={AXIS_H}
          stroke="#2e3040" strokeWidth={1}
        />
        <text
          x={xOf(t) + 3} y={AXIS_H - 8}
          fontSize={9} fill="#4a4d60"
          fontFamily="monospace"
          style={{ userSelect: "none" }}
        >
          {t}
        </text>
      </g>
    ));

    const rowDividers = displaySignals.map((_, ri) => (
      <line
        key={`rd-${ri}`}
        x1={0}      y1={rowTops[ri + 1]}
        x2={chartW} y2={rowTops[ri + 1]}
        stroke="#1a1b22" strokeWidth={1}
      />
    ));

    return { tickLines, tickLabels, rowDividers };
  }, [displaySignals, pxPerUnit, chartW, svgH, maxTime, rowTops]);

  // ── Misc derived values ───────────────────────────────────────────────────

  const hasVcd      = result?.waveform.available && result.waveform.vcd_base64;

  /** The chart as a standalone SVG, with the signal names drawn in a left column. */
  const exportSvg = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const esc   = (t: string) => t.replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);
    const ser   = new XMLSerializer();
    const names = displaySignals.map((sg, i) =>
      `<text x="8" y="${(rowTops[i] + rowTops[i + 1]) / 2 + 4}" font-family="monospace" font-size="11" fill="#c8cad6">${esc(sg.name)}</text>`).join("");
    const w = LABEL_W + chartW;
    downloadBlob("wave.svg",
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${svgH}" viewBox="0 0 ${w} ${svgH}">` +
      `<rect width="${w}" height="${svgH}" fill="#0d0e11"/>${names}` +
      `<g transform="translate(${LABEL_W},0)">${Array.from(svg.childNodes, (n) => ser.serializeToString(n)).join("")}</g></svg>`,
      "image/svg+xml");
  };

  /** Visible signals as CSV: one row per change time, values in each row's current radix. */
  const exportCsv = () => downloadBlob("wave.csv", toCsv(displaySignals.map((sg) => {
    const r = radixMap[rowKey.get(sg.id)!] ?? defaultRadix(sg.width);
    return { name: sg.name, changes: sg.changes, fmt: (v: string) => formatWithRadix(v, sg.width, r) };
  })), "text/csv");
  /** The visible signals as a cycle-by-cycle timing diagram, opened in the Studio (new tab). */
  const toTiming = () => {
    // testbench bookkeeping (integer counters, parameters) isn't part of the design's timing
    const d = fromVcd(displaySignals.filter((sg) => sg.type !== "parameter" && sg.type !== "integer"), maxTime, 32, nsPerUnit(timescale));
    try { localStorage.setItem(FROM_SIM_KEY, JSON.stringify(d)); } catch { window.alert("Your browser blocked local storage, so the diagram can't be passed on."); return; }
    window.open("/studio/timing", "_blank", "noopener");
  };
  const zoomPercent = Math.round(zoom * 100);
  const isAtFit     = Math.abs(zoom - 1.0) < 0.01;

  // ─────────────────────────────────────────────────────────────────────────
  // Render
  // ─────────────────────────────────────────────────────────────────────────

  return (
    <div
      className={[
        "flex flex-col bg-pit border-t border-rim overflow-hidden h-full outline-none",
      ].join(" ")}
      style={{ "--bf-wave": WAVE_HEX[waveColor] } as React.CSSProperties}
      tabIndex={-1}
      onKeyDown={(e) => {
        if ((e.target as HTMLElement).tagName === "INPUT" || (e.target as HTMLElement).tagName === "SELECT") return;
        if (e.key === "]" || e.key === "[") { e.preventDefault(); edgeStep(e.key === "]" ? 1 : -1); }
      }}
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }}
      onDrop={(e) => { if (e.dataTransfer.files[0]) { e.preventDefault(); openVcd(e.dataTransfer.files[0]); } }}
    >
      <PanelHeader {...{ signals, timescale, maxTime, markers, setMarkers, fmtDt, isAtFit, zoomPercent, setZoom, hiddenCount, setHidden, decodeOpen, setDecodeOpen,
                         xyOpen, setXyOpen, exportSvg, exportCsv, toTiming, isOpen, setIsOpen }}
                   hoverTime={hoverInfo?.time ?? null} vcdFile={hasVcd ? result!.waveform.vcd_base64 : null} />
      {isOpen && (vcd.signals.length > 0 || imported) && (
        <DebugBar {...{ scopes, scopeSel, setScopeSel, findText, setFindText, findStep, findRanges, findError, selectedKey, byKey, edgeStep, prevRun,
                        compareOn, setCompareOn, diff, imported, setImported, openVcd }} />
      )}

      {/* ── Empty state ────────────────────────────────────────────────────── */}
      {isOpen && signals.length === 0 && <EmptyState />}

      {/* ── Diagram body ───────────────────────────────────────────────────── */}
      {isOpen && signals.length > 0 && (
        <div className="relative flex flex-1 min-h-0 overflow-hidden">
          {xyOpen && (
            <XyPlot buses={displaySignals.filter((sg) => sg.width > 1)} signedOf={isSigned} onClose={() => setXyOpen(false)} />
          )}
          {decodeOpen && (
            <DecodePanel spec={decoder} setSpec={setDecoder} oneBit={oneBitKeys} frames={frames} onJump={jumpTo}
                         autoBit={decoder?.kind === "uart" && byKey.get(decoder.signals.line) ? autoBitTime(byKey.get(decoder.signals.line)!) : null}
                         onClose={() => setDecodeOpen(false)} />
          )}

          {/*
           * ── Left column: sticky search header + scrollable labels ──────────
           * The header (search bar) is position:sticky top-0 so it stays
           * visible as the user scrolls down through many signals.
           * The column itself scrolls vertically in sync with the SVG via
           * the shared labelScrollRef — onScroll mirrors scrollTop to the SVG
           * wrapper and vice-versa.
           */}
          <div
            ref={labelScrollRef}
            className="shrink-0 flex flex-col bg-pit border-r border-rim overflow-y-auto overflow-x-hidden"
            style={{
              width: LABEL_W,
              scrollbarWidth: "none",   // hide scrollbar — driven by SVG scroll
            }}
            onScroll={(e) => {
              // Mirror vertical scroll to SVG area
              const svgEl = scrollRef.current;
              if (svgEl) svgEl.scrollTop = (e.target as HTMLElement).scrollTop;
            }}
          >
            {/* Sticky axis spacer — search input stays pinned at top */}
            <div
              className="sticky top-0 z-10 border-b border-rim/40 bg-pit flex items-center px-2 gap-1.5 shrink-0"
              style={{ height: AXIS_H }}
            >
              {/* Search input */}
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="filter…"
                aria-label="Filter signals by name"
                className={[
                  "flex-1 min-w-0 h-4 px-1",
                  "font-mono text-[9px] text-pale placeholder:text-dim/40",
                  "bg-surface/60 border border-rim/40 rounded",
                  "focus:outline-none focus:border-phosphor/40 focus:bg-surface",
                  "transition-colors duration-100",
                ].join(" ")}
              />
              {/* Clear button — only when search is active */}
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="font-mono text-[9px] text-dim/60 hover:text-ghost shrink-0"
                  aria-label="Clear signal filter"
                >
                  ×
                </button>
              )}
            </div>

            {displaySignals.map((sig) => (
              <SignalLabel
                key={sig.id}
                sig={sig}
                hoverValue={hoverInfo?.values[sig.id]}
                radix={radixMap[rowKey.get(sig.id)!] ?? defaultRadix(sig.width)}
                onRadixChange={handleRadixChange}
                dimmed={dimmedIds.has(sig.id)}
                rowKey={rowKey.get(sig.id)!}
                onHide={handleHide}
                onMove={handleMove}
                plotted={sig.width > 1 && !!plotMap[rowKey.get(sig.id)!]}
                onPlotToggle={handlePlotToggle}
                expanded={!!expandMap[sigKey(sig)]}
                onExpandToggle={handleExpand}
                selected={selectedKey === rowKey.get(sig.id)}
                onSelect={(k) => setSelectedKey((cur) => (cur === k ? null : k))}
                differs={differing.has(sig.name)}
                onReveal={onReveal && !imported ? (sg) => onReveal(sg.name.replace(/\[\d+\]$/, ""), sg.scope ?? "") : undefined}
              />
            ))}
          </div>

          {/*
           * ── Scrollable SVG chart area ────────────────────────────────────
           *
           * overflow-x-auto: horizontal scroll for traces longer than viewport.
           * overflow-y-auto: vertical scroll when signal count exceeds panel height.
           *   ScrollTop is mirrored to the label column via the onScroll handler.
           * cursor-crosshair: signals that hover interactions are available.
           */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-x-auto overflow-y-auto cursor-crosshair select-none"
            style={{ scrollbarWidth: "thin", scrollbarColor: "#22232d transparent" }}
            onClick={handleClick}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            onScroll={(e) => {
              // Mirror vertical scroll back to label column
              const labelEl = labelScrollRef.current;
              if (labelEl) labelEl.scrollTop = (e.target as HTMLElement).scrollTop;
            }}
          >
            {/*
             * Guard: don't render SVG until containerWidth is known.
             * Without this, the first render uses the fallback pxPerUnit=4
             * and the trace appears at the wrong scale for one frame.
             */}
            {containerWidth > 0 && (
              <svg
                ref={svgRef}
                width={chartW}
                height={svgH}
                style={{ display: "block" }}
              >
                {/* ── Background fills ──────────────────────────────────── */}
                <rect x={0} y={0} width={chartW} height={svgH}  fill="#0d0e11" />
                <rect x={0} y={0} width={chartW} height={AXIS_H} fill="#13141a" />

                {/* ── Mismatch bands (yours ≠ expected) ─────────────────── */}
                {shaded?.map((h, i) => (
                  <rect key={`hl-${i}`} x={h.from * pxPerUnit} y={AXIS_H}
                        width={Math.max((h.to - h.from) * pxPerUnit, 2)} height={svgH - AXIS_H}
                        fill="#ff4f4f" opacity={0.14} />
                ))}
                {shaded?.[0] && (
                  <g>
                    <line x1={shaded[0].from * pxPerUnit} x2={shaded[0].from * pxPerUnit} y1={AXIS_H} y2={svgH}
                          stroke="#ff4f4f" strokeWidth={1.5} strokeDasharray="3 3" />
                    <text x={shaded[0].from * pxPerUnit + 4} y={AXIS_H - 6} fontSize={9} fill="#ff4f4f" fontFamily="monospace">
                      first difference
                    </text>
                  </g>
                )}

                {/* ── Value-search matches: amber ticks along the axis ─── */}
                {findRanges.slice(0, 500).map((r, i) => (
                  <rect key={`fm-${i}`} x={r.from * pxPerUnit} y={AXIS_H - 5} width={Math.max((r.to - r.from) * pxPerUnit, 2)} height={4}
                        fill="#ffb547" opacity={0.85} pointerEvents="none" />
                ))}

                {/* ── Grid infrastructure ───────────────────────────────── */}
                {gridElements.tickLines}
                {gridElements.rowDividers}
                {gridElements.tickLabels}

                {/* ── Signal waveforms ──────────────────────────────────── */}
                {dimmedWaveformElements}

                {/* ── Decoded protocol frames, over the decoder's primary signal ── */}
                {decodeOverlay}

                {/* ── Pinned markers A / B ──────────────────────────────── */}
                {(["a", "b"] as const).map((k) => {
                  const t = markers[k];
                  if (t === null) return null;
                  const x = t * pxPerUnit;
                  return (
                    <g key={`mk-${k}`} pointerEvents="none">
                      <line x1={x} x2={x} y1={2} y2={svgH} stroke={MARKER_COLOR[k]} strokeWidth={1.25} />
                      <text x={x + 3} y={10} fontSize={9} fill={MARKER_COLOR[k]} fontFamily="monospace">
                        {k.toUpperCase()}
                      </text>
                    </g>
                  );
                })}

                {/*
                 * ── Vertical cursor line ──────────────────────────────────
                 *
                 * Initially hidden with visibility:hidden (not display:none).
                 * visibility:hidden keeps the element in the layout tree,
                 * avoiding a forced reflow when it first becomes visible.
                 *
                 * x1/x2 and visibility are set by direct DOM writes in
                 * handleMouseMove — completely bypassing React's render cycle.
                 */}
                <line
                  ref={cursorLineRef}
                  x1={0} y1={0}
                  x2={0} y2={svgH}
                  stroke="#00e87a"
                  strokeWidth={1}
                  strokeDasharray="3 3"
                  opacity={0.55}
                  style={{ visibility: "hidden" }}
                />

                {/*
                 * ── Cursor time label ─────────────────────────────────────
                 *
                 * Floats in the AXIS_H band, just above the first signal row.
                 * text-anchor flips to "end" when near the right edge so the
                 * label doesn't overflow (computed in handleMouseMove).
                 */}
                <text
                  ref={cursorLabelRef}
                  x={0} y={AXIS_H - 8}
                  fontSize={9}
                  fill="#00e87a"
                  fontFamily="monospace"
                  style={{ visibility: "hidden", userSelect: "none" }}
                />
              </svg>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
