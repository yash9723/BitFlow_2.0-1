/** lib/firmware/tasks.ts — the graded tasks of /firmware, as learners see them. How each is judged is lib/firmware/judge.ts, on the server. */
export interface Task { id: string; n: number; part: string; title: string; xp: number; /** What to do, in **bold** and `code`. */ say: string[]; /** Help, a bit more each time. */ hints: string[]; start: string }

const HEAD = '#include "board.h"\n\n';
export const TASKS: Task[] = [
  {
    id: "light", n: 1, part: "Registers and time", title: "Light one LED", xp: 15,
    say: ["`LEDS` is a register: a word at a fixed address that isn't memory but hardware. Each of its lowest eight bits is one LED.", "Turn **LED 3** on. Leave the other seven off, and let it stay that way."],
    hints: ["LED 3 is bit 3, and counting starts at 0. A 1 in that place means on.", "`1 << 3` is a number with only bit 3 set."],
    start: `${HEAD}int main(void) {\n  // LED 3 on, all the others off\n\n  while (1) {}\n}\n`,
  },
  {
    id: "blink", n: 2, part: "Registers and time", title: "Blink", xp: 15,
    say: ["Make **LED 0** blink: on for half a second, off for half a second, and so on. The others stay off.", "`wait(ticks)` waits. The board's clock ticks `TICKS_PER_SECOND` times a second."],
    hints: ["Change the LED, wait, and do it again for ever.", "`LEDS = LEDS ^ 1;` turns bit 0 over and leaves the rest alone."],
    start: `${HEAD}int main(void) {\n  while (1) {\n    // on for half a second, off for half a second\n  }\n}\n`,
  },
  {
    id: "follow", n: 3, part: "Registers and time", title: "Follow the buttons", xp: 15,
    say: ["`BUTTONS` works the other way round: you read it. Bits 0 to 5 are the six buttons, and a bit is 1 while its button is held.", "Make each of LEDs 0 to 5 shine exactly while its button is held. Several can be held at once."],
    hints: ["The two registers use the same bits. What's the shortest thing you can write?", "It has to keep looking: read the buttons again and again."],
    start: `${HEAD}int main(void) {\n  while (1) {\n    // LED 0 for button 0, LED 1 for button 1, ...\n  }\n}\n`,
  },
  {
    id: "one-bit", n: 4, part: "Registers and time", title: "Only that bit", xp: 25,
    say: ["The LEDs start as `0x2A`. Other parts of the program rely on them, so they mustn't change.", "Each time **button 0** goes down, turn **LED 7** over: on, then off, then on. Holding the button does nothing more."],
    hints: ["`LEDS |= 0x80;` sets one bit, `LEDS &= ~0x80;` clears it, and `LEDS ^= 0x80;` turns it over. The other bits stay as they are.", "To see the moment it goes down, remember what the button was the last time you looked. It's down now and wasn't then."],
    start: `${HEAD}int main(void) {\n  LEDS = 0x2A;\n\n  while (1) {\n    // when button 0 goes down, turn LED 7 over\n  }\n}\n`,
  },
  {
    id: "runner", n: 5, part: "Registers and time", title: "A light that runs", xp: 25,
    say: ["One LED is lit at a time. The light starts at LED 0, moves up to LED 7, then back down to LED 0, and so on for ever.", "It stays on each LED for a tenth of a second. That goes for the two ends as well: LED 7 comes once at each turn, not twice."],
    hints: ["Keep the place in one variable and the direction in another.", "Turn round when you're at an end, before you move."],
    start: `${HEAD}int main(void) {\n  while (1) {\n  }\n}\n`,
  },
  {
    id: "bounce", n: 6, part: "Registers and time", title: "Buttons bounce", xp: 35,
    say: ["A real button doesn't close once. Its metal bounces, so for up to 10 milliseconds the bit flickers between 0 and 1, both when it's pressed and when it's let go.", "Count how often **button 0** is pressed, and show the count on the LEDs as a binary number. One press counts once. A press lasts at least 50 milliseconds."],
    hints: ["Counting every change from 0 to 1 counts the bounces too. Run it and see.", "Believe a new value only once it has stayed the same for a while: longer than the bouncing, shorter than a press."],
    start: `${HEAD}int main(void) {\n  unsigned count = 0;\n\n  while (1) {\n    LEDS = count;\n  }\n}\n`,
  },
  {
    id: "dim", n: 7, part: "Registers and time", title: "Half-light", xp: 35,
    say: ["An LED is on or off, and nothing in between. But if it flickers faster than you can see, it looks dimmer.", "Make **LED 0** shine at a quarter of full brightness: lit a quarter of the time, and going through a whole cycle at least 100 times a second. **LED 1** stays fully on, to compare."],
    hints: ["One cycle can be at most 500 ticks. For how many of them is the LED on?", "`TIME` counts by itself. What does `TIME % 400` do?"],
    start: `${HEAD}int main(void) {\n  while (1) {\n    // LED 1 always on, LED 0 a quarter of the time\n  }\n}\n`,
  },
  {
    id: "two", n: 8, part: "Registers and time", title: "Two things at once", xp: 40,
    say: ["**LED 0** changes every 0.3 seconds, and **LED 1** every 0.7 seconds. Neither may wait for the other.", "Both start off."],
    hints: ["While `wait` is waiting, nothing else can happen. So don't wait: look at `TIME`, and do what's due.", "Remember when each LED changed last. `TIME - last >= 15000` is right even when the clock runs over."],
    start: `${HEAD}int main(void) {\n  while (1) {\n    // LED 0 every 0.3 s, LED 1 every 0.7 s\n  }\n}\n`,
  },
];
export const taskById = (id: unknown) => TASKS.find((t) => t.id === id);
