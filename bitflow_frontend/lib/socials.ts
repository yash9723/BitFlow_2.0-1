/**
 * lib/socials.ts — BitFlow's own accounts, in one place: the footer row, the home page, the dashboard, /socials and
 * the site's schema.org sameAs (app/layout.tsx) all read this list. Icons are 24×24 SVG path data.
 */
export interface Social {
  id: "whatsapp" | "instagram" | "linkedin";
  name: string;
  handle: string;
  href: string;
  /** What you get there, for /socials. */
  blurb: string;
  /** Listed as the same organisation in structured data (a public profile page, not a group invite). */
  sameAs?: string;
  icon: { d: string; fill: boolean } | { rect: true };
}

export const SOCIALS: readonly Social[] = [
  {
    id: "whatsapp", name: "WhatsApp", handle: "BitFlow community",
    href: "https://chat.whatsapp.com/EDj3tTHgefx1BXI95E0bPF",
    blurb: "The community group: ask questions, share what you built and talk to other people learning hardware design.",
    icon: { fill: true, d: "M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.48 1.32 5L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91C21.96 6.45 17.5 2 12.04 2zm5.8 14.02c-.24.68-1.4 1.3-1.93 1.36-.5.06-1.05.09-3.14-.65-2.64-1.02-4.34-3.7-4.47-3.87-.13-.17-1.07-1.42-1.07-2.71s.68-1.93.92-2.19c.24-.26.53-.32.7-.32.18 0 .35 0 .5.01.16.01.38-.06.6.46.24.56.8 1.95.87 2.09.07.14.11.31.02.5-.09.19-.13.31-.27.47-.13.16-.28.36-.4.48-.13.13-.27.28-.12.55.16.27.7 1.16 1.51 1.88 1.04.93 1.92 1.22 2.19 1.36.27.13.43.11.59-.07.16-.18.68-.79.86-1.06.18-.27.36-.22.6-.13.24.09 1.53.72 1.79.85.27.13.44.2.51.31.06.12.06.65-.18 1.33z" },
  },
  {
    id: "instagram", name: "Instagram", handle: "@bitflow__official",
    href: "https://www.instagram.com/bitflow__official?igsh=MWxtZDA0aHpiZnByMw==",
    blurb: "Short posts about chips, Verilog and what's new on BitFlow.",
    sameAs: "https://www.instagram.com/bitflow__official",
    icon: { rect: true },
  },
  {
    id: "linkedin", name: "LinkedIn", handle: "BitFlow VLSI Community",
    href: "https://www.linkedin.com/company/bitflow-vlsi-community/",
    blurb: "BitFlow news and releases. Certificates you earn on BitFlow can be added to your LinkedIn profile.",
    sameAs: "https://www.linkedin.com/company/bitflow-vlsi-community/",
    icon: { fill: true, d: "M20.45 20.45h-3.55v-5.57c0-1.33-.02-3.03-1.85-3.03-1.85 0-2.14 1.45-2.14 2.94v5.66H9.36V9h3.41v1.56h.05c.47-.9 1.63-1.85 3.36-1.85 3.59 0 4.25 2.37 4.25 5.45v6.29zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45z" },
  },
];

export const SAME_AS = SOCIALS.flatMap((s) => (s.sameAs ? [s.sameAs] : []));
