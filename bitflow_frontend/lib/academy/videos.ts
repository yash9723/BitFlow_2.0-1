/**
 * lib/academy/videos.ts — the Academy's short explainer videos (ManimGX scenes in manim/, rendered to
 * public/academy/video/). Each has a poster and caption cues; the cues make the subtitle track and the transcript, so
 * the two never disagree. scripts/academy-video.check.ts checks the files exist and the scenes' numbers are the model's.
 */
export interface Cue { from: number; to: number; text: string }
export interface AcademyVideo { id: string; title: string; seconds: number; cues: Cue[] }

export const VIDEOS: AcademyVideo[] = [
  {
    id: "cmos-inverter", title: "A CMOS inverter, switch by switch", seconds: 34.4,
    cues: [
      { from: 0, to: 2.6, text: "A CMOS inverter: two transistors that never agree." },
      { from: 2.6, to: 6.2, text: "A PMOS above, joined to the supply. An NMOS below, joined to ground. One input drives both gates." },
      { from: 6.2, to: 10.6, text: "Input low: the PMOS is on, so the output joins the supply and reads 1." },
      { from: 10.6, to: 14.2, text: "Input high: the NMOS is on, so the output joins ground and reads 0." },
      { from: 15.2, to: 23.4, text: "Sweep the input from 0 to 1.8 V and trace the output: flat, a sharp fall, flat again." },
      { from: 23.4, to: 25.8, text: "It switches at 0.90 V, half the supply, because the PMOS is 2.5 times wider than the NMOS." },
      { from: 25.8, to: 31, text: "Current from the supply only flows while both transistors are partly on: 62 µA at the switching point." },
      { from: 31.8, to: 34.4, text: "Input up, output down. Current only while it switches." },
    ],
  },
];

export const videoById = (id: string) => VIDEOS.find((v) => v.id === id);
export const videoSrc = (id: string) => `/academy/video/${id}.mp4`;
export const posterSrc = (id: string) => `/academy/video/${id}.jpg`;

/** The cues as a WebVTT file. */
export function vttOf(v: AcademyVideo): string {
  const t = (s: number) => {
    const ms = Math.round(s * 1000), h = Math.floor(ms / 3.6e6), m = Math.floor((ms % 3.6e6) / 6e4), sec = Math.floor((ms % 6e4) / 1000);
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}.${String(ms % 1000).padStart(3, "0")}`;
  };
  return "WEBVTT\n\n" + v.cues.map((c, i) => `${i + 1}\n${t(c.from)} --> ${t(c.to)}\n${c.text}\n`).join("\n");
}
