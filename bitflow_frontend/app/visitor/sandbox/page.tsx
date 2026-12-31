/** app/visitor/sandbox/page.tsx — /sandbox for someone who isn't signed in: the page about it, built ahead of time (next.config.js sends them here). The Sandbox itself is not part of it. */
import SandboxWindow from "@/components/sandbox/SandboxWindow";

export { metadata } from "@/app/sandbox/layout";
export const dynamic = "force-static";
export default function Page() { return <SandboxWindow />; }
