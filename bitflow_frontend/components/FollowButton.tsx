"use client";
/** components/FollowButton.tsx — follow a public profile (POST /api/follow): their activity shows in your Following feed. */
import { useState } from "react";

export default function FollowButton({ username, following: initial, onCount }: { username: string; following: boolean; onCount?: (n: number) => void }) {
  const [following, setFollowing] = useState(initial);
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    setBusy(true);
    const res = await fetch("/api/follow", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, on: !following }) });
    const data = await res.json().catch(() => ({}));
    if (res.ok) { setFollowing(data.following); onCount?.(data.followers); } else window.alert(data.error ?? "Couldn't follow.");
    setBusy(false);
  };
  return (
    <button onClick={toggle} disabled={busy} aria-pressed={following}
            className={`w-full py-1.5 rounded-lg border text-[11px] font-mono transition-colors ${following ? "border-rim text-pale hover:text-danger hover:border-danger/40" : "border-phosphor/60 text-phosphor hover:bg-phosphor/10"}`}>
      {following ? "Following" : "Follow"}
    </button>
  );
}
