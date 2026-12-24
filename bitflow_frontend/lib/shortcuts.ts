/** lib/shortcuts.ts — the site's keyboard shortcuts, as shown in Ctrl+K (components/CommandPalette.tsx) and in the guide (/guide/reference). */
export const SHEET: { where: string; keys: [string, string][] }[] = [
  { where: "Everywhere", keys: [["Ctrl/⌘ + K", "command palette"], ["Esc", "close a dialog"]] },
  { where: "Sandbox and problems", keys: [["Ctrl/⌘ + Enter", "run the simulation"], ["Ctrl/⌘ + /", "comment lines"], ["Ctrl/⌘ + F", "find in the editor"], ["Ctrl/⌘ + S", "save a version of the open project (Sandbox)"]] },
  { where: "Circuit editor", keys: [["Ctrl + Z / Ctrl + Shift + Z", "undo / redo"], ["Ctrl + C / X / V / D", "copy / cut / paste / duplicate"],
    ["Ctrl + G", "make a block from the selection"], ["Delete", "delete the selection"], ["Arrows", "nudge (Shift: ×5)"], ["Ctrl + wheel", "zoom"],
    ["Space + drag", "pan"], ["?", "all circuit shortcuts"]] },
  { where: "Waveform viewer", keys: [["Wheel / trackpad", "zoom around the pointer"], ["Click", "place marker A"], ["Shift + click", "place marker B (Δt)"]] },
];
