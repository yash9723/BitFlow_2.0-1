import type { Metadata } from "next";
import FollowList from "@/components/FollowList";

export const dynamic = "force-dynamic";
type Props = { params: { username: string } };

export function generateMetadata({ params }: Props): Metadata {
  return { title: `People following ${decodeURIComponent(params.username)}`, robots: { index: false } };
}

export default function Page({ params }: Props) {
  return <FollowList username={params.username} which="followers" />;
}
