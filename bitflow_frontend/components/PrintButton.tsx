"use client";
/** components/PrintButton.tsx — prints the page (its `print-page` part: app/globals.css). */
export default function PrintButton({ children = "Print this page" }: { children?: React.ReactNode }) {
  return (
    <button type="button" onClick={() => window.print()}
            className="rounded-md border border-rim px-4 py-2.5 text-[15px] text-pale transition-colors hover:border-ghost hover:text-bright focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor print:hidden">{children}</button>
  );
}
