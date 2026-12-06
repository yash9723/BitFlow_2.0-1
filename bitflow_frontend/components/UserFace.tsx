"use client";
/**
 * components/UserFace.tsx — a person's face: their uploaded photo (`photo`, from lib/photo.ts photoFor) when shown,
 * otherwise the pixel avatar. If the photo doesn't load (removed, profile hidden by reports), it falls back to the avatar.
 */
import { useState } from "react";
import Avatar from "@/components/Avatar";

export default function UserFace({ photo, avatar, seed, size = 32, className = "", label, animate }: {
  photo?: string | null; avatar?: string | null; seed: string; size?: number; className?: string; label?: string; animate?: boolean;
}) {
  const [broken, setBroken] = useState<string | null>(null);
  if (photo && broken !== photo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- served by our own route with its own cache headers
      <img src={photo} width={size} height={size} alt={label ?? ""} aria-hidden={label ? undefined : true} loading="lazy" decoding="async"
           onError={() => setBroken(photo)} className={`rounded-[3px] shrink-0 object-cover bg-pit ${className}`} style={{ width: size, height: size }} />
    );
  }
  return <Avatar value={avatar} seed={seed} size={size} className={className} label={label} animate={animate} />;
}
