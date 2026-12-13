/**
 * lib/flashcards.ts — every Academy flashcard under one key, "<topic slug>/<card id>" (card ids are only unique
 * within a topic). Used by app/api/review (FSRS schedules in CardReview) and app/review.
 */
import { ACADEMY_TOPICS } from "@/lib/academy-content";

export interface Card { key: string; topic: string; title: string; front: string; back: string }

export const cardKey = (topic: string, id: string) => `${topic}/${id}`;

export const ALL_CARDS: Card[] = ACADEMY_TOPICS.flatMap((t) =>
  t.flashcards.map((c) => ({ key: cardKey(t.slug, c.id), topic: t.slug, title: t.title, front: c.front, back: c.back })));

const BY_KEY = new Map(ALL_CARDS.map((c) => [c.key, c]));
export const cardByKey = (key: string) => BY_KEY.get(key);

/** New cards introduced per day in /review, so a first visit isn't 200 cards. */
export const NEW_PER_DAY = 15;
