/**
 * app/opengraph-image.tsx — the 1200×630 preview shown when a BitFlow link is shared and the page has no picture of its own
 * (Open Graph and Twitter): the site's line beside a real finished layout. The others are in lib/share-pictures.tsx.
 */
import { ImageResponse } from "next/og";
import { HOME_TILES } from "@/lib/chip/home";
import { SIZE, beside, tilesSvg } from "@/lib/share-pictures";
import { SITE_NAME, SITE_TAGLINE } from "@/lib/site";

export const alt = `${SITE_NAME} — ${SITE_TAGLINE}`;
export const size = SIZE;
export const contentType = "image/png";

export default function OpengraphImage() {
  const tile = HOME_TILES.find((t) => t.id === "fibonacci")!.tile;
  return new ImageResponse(beside(SITE_TAGLINE, "Write it, simulate it, and see it as a finished chip layout. All in your browser.", tilesSvg([{ tile, col: 0, row: 0 }], 5)), size);
}
