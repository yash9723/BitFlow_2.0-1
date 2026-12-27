/** scripts/firmware/programs.ts — a right answer to every task of /firmware, and wrong ones with what the judge has to say about them. For scripts/firmware.check.ts only. */
const H = '#include "board.h"\n', loop = (body: string, before = "") => `${H}int main(void) {\n  ${before}\n  while (1) {\n    ${body}\n  }\n}\n`;
export const RIGHT: Record<string, string> = {
  light: loop("", "LEDS = 1 << 3;"),
  blink: loop("LEDS ^= 1; wait(TICKS_PER_SECOND / 2);"),
  follow: loop("LEDS = BUTTONS;"),
  "one-bit": loop("unsigned now = BUTTONS & 1; if (now && !was) LEDS ^= 0x80; was = now;", "LEDS = 0x2A; unsigned was = 0;"),
  runner: loop("LEDS = 1u << at; wait(TICKS_PER_SECOND / 10); if (at == 7) step = -1; if (at == 0) step = 1; at += step;", "int at = 0, step = 1;"),
  bounce: loop("unsigned now = BUTTONS & 1; if (now != seen) { seen = now; since = TIME; } if (seen != real && TIME - since > 1000) { real = seen; if (real) count++; } LEDS = count;", "unsigned count = 0, seen = 0, real = 0, since = 0;"),
  dim: loop("LEDS = TIME % 400 < 100 ? 3 : 2;"),
  two: loop("unsigned now = TIME; if (now - a >= 15000) { a += 15000; LEDS ^= 1; } if (now - b >= 35000) { b += 35000; LEDS ^= 2; }", "unsigned a = TIME, b = a;"),
};
export const WRONG: Record<string, [code: string, says: RegExp][]> = {
  light: [[loop(""), /All the LEDs are off/], [loop("", "LEDS = 3;"), /0b00000011/], [loop("", "LEDS = 12;"), /so is LED 2/], [loop("LEDS ^= 8; wait(1000);", "LEDS = 8;"), /changed on the way|All the LEDs are off/]],
  blink: [[loop("LEDS ^= 1; wait(TICKS_PER_SECOND);"), /It should be 0\.50 s/], [loop("LEDS = 1;"), /changed only once/], [loop("LEDS ^= 3; wait(TICKS_PER_SECOND / 2);"), /Only LED 0/], [loop("LEDS = 1; wait(25000); LEDS = 0; wait(12000);"), /was off for 0\.24 s/], [loop("", "for (int i = 0; i < 4; i++) { LEDS ^= 1; wait(25000); }"), /stopped changing/]],
  follow: [[loop("", "LEDS = BUTTONS;"), /the LEDs show 0b00000000/], [loop("LEDS = BUTTONS & 1;"), /With 0b/], [loop("LEDS = ~BUTTONS;"), /Nothing is held/], [loop("LEDS = BUTTONS; LEDS = 0;"), /With 0b|kept changing/]],
  "one-bit": [[loop("if (BUTTONS & 1) LEDS ^= 0x80;", "LEDS = 0x2A;"), /LED 7 changed \d+ times|It should be/], [loop("unsigned now = BUTTONS & 1; if (now && !was) LEDS = LEDS & 0x80 ? 0 : 0x80; was = now;", "LEDS = 0x2A; unsigned was = 0;"), /have to stay/], [loop("unsigned now = BUTTONS; if (now && !was) LEDS ^= 0x80; was = now;", "LEDS = 0x2A; unsigned was = 0;"), /LED 7/], [loop("", "LEDS = 0x2A;"), /first time, and LED 7 is off/]],
  runner: [[loop("LEDS = 1u << at; wait(5000); at = (at + 1) & 7;", "int at = 0;"), /LED 6 should be on/], [loop("for (int i = 0; i < 8; i++) { LEDS = 1u << i; wait(5000); } for (int i = 7; i >= 0; i--) { LEDS = 1u << i; wait(5000); }"), /stayed on LED 7 for 0\.2/], [loop("LEDS = 1u << at; wait(2500); if (at == 7) step = -1; if (at == 0) step = 1; at += step;", "int at = 0, step = 1;"), /for 0\.05/], [loop("", "LEDS = 1;"), /doesn't move/]],
  bounce: [[loop("unsigned now = BUTTONS & 1; if (now && !was) count++; was = now; LEDS = count;", "unsigned count = 0, was = 0;"), /Some bounces were counted/], [loop("if (BUTTONS & 1) { count++; wait(20000); } LEDS = count;", "unsigned count = 0;"), /A press was missed|Some bounces/], [loop("LEDS = 0;"), /A press was missed/]],
  dim: [[loop("LEDS = 3;"), /on all the time/], [loop("LEDS = TIME % 400 < 200 ? 3 : 2;"), /It should be 25%/], [loop("LEDS = TIME % 4000 < 1000 ? 3 : 2;"), /flicker/], [loop("LEDS = TIME % 400 < 100 ? 3 : 0;"), /LED 1 should be on all the time/]],
  two: [[loop("LEDS ^= 1; wait(15000); LEDS ^= 2; wait(35000);"), /It should be/], [loop("LEDS ^= 1; wait(15000);"), /LED 1 never changed/], [loop("unsigned now = TIME; if (now % 15000 == 0) LEDS ^= 1; if (now % 35000 == 0) LEDS ^= 2;"), /LED [01]/]],
};
/** It says something and is over: the last byte still has to go out. */
export const ENDS = `${H}int main(void) { print("Done.\\n"); return 0; }\n`;
/** What stops a program: each must be told, and none may hang the judge. */
export const BROKEN: [code: string, says: RegExp][] = [[loop("", "*(volatile int *)4 = 1;"), /no memory/], [loop("", "volatile int a[4]; a[100000] = 1;"), /no memory/], [`${H}int main(void) { return 0; }\n`, /All the LEDs are off/]];
