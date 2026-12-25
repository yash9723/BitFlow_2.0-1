"use client";
/**
 * components/sandbox/GoOn.tsx — a visitor who was on the way to something in the Sandbox (a pairing invite, or a tour from the guide) is asked
 * to sign in at once and then carries on to it. Anything else in the address, such as a post's ?utm_source=, still gets the page.
 */
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PAIR_PARAM } from "@/lib/pair";

export default function GoOn() {
  const params = useSearchParams(), router = useRouter();
  // Read once, before the tour takes its part out of the address (components/guide/TourLoader.tsx).
  const [next] = useState(() => (params?.has(PAIR_PARAM) || params?.has("guide") ? `/sandbox?${params}` : null));
  useEffect(() => { if (next) router.replace(`/login?next=${encodeURIComponent(next)}`); }, [next, router]);
  return null;
}
