/**
 * lib/layout-poll.ts — when a page asks about its layout again. At once, without a timer, if the last answer was held for a while
 * (lib/layout-start.ts layoutNews): browsers slow timers in a hidden tab to one a minute, and the layout machine only runs while
 * it's being asked, so a timer there would make the layout run out of time. A quick answer waits two seconds, so an outage can't turn into a flood.
 */
export function askAgain(askedAt: number, ask: () => void): ReturnType<typeof setTimeout> | undefined {
  if (performance.now() - askedAt < 1000) return setTimeout(ask, 2000);
  ask();
}
