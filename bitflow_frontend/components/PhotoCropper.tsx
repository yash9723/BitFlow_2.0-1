"use client";
/**
 * components/PhotoCropper.tsx — upload a profile photo (adults only). Opens the file in the browser, lets you drag and
 * zoom a square crop, and redraws it on a canvas as a 256×256 WebP (JPEG where the browser can't make WebP). Redrawing
 * drops the camera's EXIF/GPS data. POST /api/profile/photo checks it again (lib/photo.ts); DELETE removes it.
 */
import { useEffect, useRef, useState } from "react";
import { MAX_PHOTO_BYTES, PHOTO_SIDE } from "@/lib/photo";

const VIEW = 200;   // the crop box on screen, px

async function encode(canvas: HTMLCanvasElement): Promise<Blob | null> {
  for (const q of [0.86, 0.75, 0.6, 0.45]) {
    let blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", q));
    if (!blob || blob.type !== "image/webp") blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", q));
    if (blob && blob.size <= MAX_PHOTO_BYTES) return blob;
  }
  return null;
}

export default function PhotoCropper({ photo, onChange }: { photo: string | null; onChange: (url: string | null) => void }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [off, setOff] = useState({ x: 0, y: 0 });
  const [status, setStatus] = useState<string | null>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  // The image covers the square at zoom 1; offsets are in screen px, clamped so the square stays covered.
  const base = img ? VIEW / Math.min(img.naturalWidth, img.naturalHeight) : 1;
  const w = img ? img.naturalWidth * base * zoom : 0, h = img ? img.naturalHeight * base * zoom : 0;
  const clamp = (o: { x: number; y: number }) => ({ x: Math.min(0, Math.max(VIEW - w, o.x)), y: Math.min(0, Math.max(VIEW - h, o.y)) });
  const pos = clamp(off);

  useEffect(() => {
    const c = canvas.current;
    if (!c || !img) return;
    const ctx = c.getContext("2d")!;
    const k = PHOTO_SIDE / VIEW;
    ctx.imageSmoothingQuality = "high";
    ctx.clearRect(0, 0, PHOTO_SIDE, PHOTO_SIDE);
    ctx.drawImage(img, pos.x * k, pos.y * k, w * k, h * k);
  }, [img, pos.x, pos.y, w, h]);

  const pick = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) { setStatus("Choose an image file."); return; }
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      const s = VIEW / Math.min(im.naturalWidth, im.naturalHeight);
      setImg(im); setZoom(1); setOff({ x: (VIEW - im.naturalWidth * s) / 2, y: (VIEW - im.naturalHeight * s) / 2 }); setStatus(null);
    };
    im.onerror = () => setStatus("That image couldn't be opened.");
    im.src = url;
  };

  const upload = async () => {
    if (!canvas.current) return;
    setStatus("Uploading…");
    const blob = await encode(canvas.current);
    if (!blob) { setStatus("Couldn't make the photo small enough. Try another."); return; }
    const res = await fetch("/api/profile/photo", { method: "POST", headers: { "Content-Type": blob.type }, body: blob });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) { setStatus(json.error ?? "Couldn't upload."); return; }
    setImg(null); setStatus("Photo saved"); onChange(json.photo);
  };
  const remove = async () => {
    setStatus("Removing…");
    const res = await fetch("/api/profile/photo", { method: "DELETE" });
    setStatus(res.ok ? "Photo removed: your pixel avatar shows again." : "Couldn't remove it.");
    if (res.ok) onChange(null);
  };

  const btn = "px-2.5 py-1 rounded border border-rim text-ghost hover:text-bright";
  return (
    <div className="space-y-3 text-[11px]">
      <div className="flex flex-wrap items-center gap-2">
        <label className={`${btn} cursor-pointer`}>
          {photo ? "Change photo" : "Upload photo"}
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {photo && !img && <button type="button" onClick={remove} className={btn}>Remove photo</button>}
      </div>
      {img && (
        <div className="flex flex-col sm:flex-row gap-4 items-start">
          <div aria-label="Drag to move the photo in the square" role="img"
               className="relative overflow-hidden rounded border border-rim bg-void touch-none cursor-grab active:cursor-grabbing shrink-0"
               style={{ width: VIEW, height: VIEW }}
               onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, ox: pos.x, oy: pos.y }; }}
               onPointerMove={(e) => { const d = drag.current; if (d) setOff(clamp({ x: d.ox + e.clientX - d.x, y: d.oy + e.clientY - d.y })); }}
               onPointerUp={() => { drag.current = null; }}>
            <canvas ref={canvas} width={PHOTO_SIDE} height={PHOTO_SIDE} className="w-full h-full" />
          </div>
          <div className="space-y-3">
            <label className="block text-ghost">Zoom
              <input type="range" min={1} max={4} step={0.01} value={zoom} className="block w-40 mt-1"
                     onChange={(e) => {
                       const z = Number(e.target.value), c = VIEW / 2;
                       setOff(clamp({ x: c - (c - pos.x) * (z / zoom), y: c - (c - pos.y) * (z / zoom) }));   // zoom about the centre
                       setZoom(z);
                     }} />
            </label>
            <p className="text-dim max-w-56">Shown on your public profile, search and hover cards. Camera data is removed before upload.</p>
            <div className="flex gap-2">
              <button type="button" onClick={upload} className="px-3 py-1 rounded bg-phosphor text-void font-semibold">Save photo</button>
              <button type="button" onClick={() => { setImg(null); setStatus(null); }} className={btn}>Cancel</button>
            </div>
          </div>
        </div>
      )}
      {status && <p role="status" className="text-ghost">{status}</p>}
    </div>
  );
}
