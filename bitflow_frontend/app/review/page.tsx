/** app/review/page.tsx — today's flashcard review across the Academy (components/academy/ReviewSession.tsx). */
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import ReviewSession from "@/components/academy/ReviewSession";
import { pageMeta } from "@/lib/site";

export const metadata = { ...pageMeta("/review", "Review",
  "Today's flashcards from every Academy chapter, spaced so you remember them."), robots: { index: false } };

export default function ReviewPage() {
  return (
    <main className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <div className="max-w-2xl mx-auto px-6 pt-14 pb-20">
        <p className="font-term text-[11px] uppercase tracking-[0.2em] text-dim">Academy · spaced repetition</p>
        <h1 className="mt-2 font-serif text-[36px] leading-tight text-bright">Review</h1>
        <p className="mt-3 mb-8 text-[14px] text-pale max-w-[52ch]">
          Cards come back just before you&apos;d forget them. A few minutes a day keeps every chapter fresh.
        </p>
        <ReviewSession />
      </div>
      <SiteFooter />
    </main>
  );
}
