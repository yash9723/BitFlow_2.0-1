// wave/entry.ts — the site's waveform renderer for the plugin's JCEF tab: bitflowWave(base64 VCD, light) draws into #wave.
import { parseVcd } from "../../../bitflow_frontend/lib/vcd-parser";
import { waveformSvg } from "../../../bitflow_frontend/lib/waveform-svg";

(globalThis as unknown as { bitflowWave: (b64: string, light: boolean) => void }).bitflowWave = (b64, light) => {
  const text = new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
  const { svg, shown, total } = waveformSvg(parseVcd(text), {}, { width: 1400, theme: light ? "light" : "dark", maxSignals: 64 });
  document.getElementById("wave")!.innerHTML = svg;   // waveform-svg escapes every name and value it draws
  if (shown < total) document.getElementById("note")!.textContent = `Showing ${shown} of ${total} signals.`;
};
