"use client";

import { useEffect, useState } from "react";
import AuthGate from "@/components/AuthGate";
import ProfileView from "@/components/ProfileView";
import type { ProfileData } from "@/lib/profile";
import PixelLoader from "@/components/pixel/PixelLoader";

/** Where the old in-page settings anchors (still in sent emails) live now. Those links are full page loads. */
const MOVED: Record<string, string> = { "#settings": "/settings/profile", "#security": "/settings/account", "#email": "/settings/notifications" };

function ProfileContent() {
  const [data, setData] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => { const to = MOVED[location.hash]; if (to) location.replace(to); }, []);

  useEffect(() => {
    fetch("/api/profile")
      .then((r) => r.json())
      .then((json) => setData(json?.user ? json : null))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div className="min-h-screen bg-void text-bright flex items-center justify-center">
        <PixelLoader size="lg" label="Loading your profile…" />
      </div>
    );
  }
  return <ProfileView data={data} own />;
}

export default function ProfilePage() {
  return (
    <AuthGate>
      <ProfileContent />
    </AuthGate>
  );
}
