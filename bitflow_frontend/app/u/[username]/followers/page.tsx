import type { Metadata } from "next";
import FollowList from "@/components/FollowList";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false } };

export default function Page({ params }: { params: { username: string } }) {
  return <FollowList username={params.username} which="followers" />;
}
