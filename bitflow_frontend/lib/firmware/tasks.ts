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
  {
    id: "hello", n: 9, part: "The serial line", title: "Say hello", xp: 20,
    say: ["The serial line sends one byte at a time, and each takes 40 ticks. When the line is free, `UART_STATUS & UART_READY` isn't 0. Whatever you write to `UART_DATA` before that is lost.", "Send `Hello, board!` and a new line, `\\n`. `print` does it in one call, so write it yourself this time."],
    hints: ["Before each byte, wait in a loop until the line is free.", "A text in C ends with a 0: `while (*text) send(*text++);`"],
    start: `${HEAD}static void send(char c) {\n  // wait until the line is free, then write the byte\n}\n\nint main(void) {\n\n  while (1) {}\n}\n`,
  },
  {
    id: "hex", n: 10, part: "The serial line", title: "In hexadecimal", xp: 25,
    say: ["Each time the buttons change, send what `BUTTONS` holds as two hexadecimal digits and a new line. With buttons 1, 3 and 5 held, that's `2A`.", "Send nothing before the first change, and nothing while they stay the same. The letters are capitals."],
    hints: ["The first digit is `value >> 4`, the second `value & 15`.", "`\"0123456789ABCDEF\"[n]` is the letter for a digit."],
    start: `${HEAD}int main(void) {\n  while (1) {\n    // when the buttons change: two digits and a new line\n  }\n}\n`,
  },
  {
    id: "reverse", n: 11, part: "The serial line", title: "Backwards", xp: 30,
    say: ["Now somebody types to you. When a byte has come in, `UART_STATUS & UART_CAME` isn't 0, and the byte is in `UART_DATA`. Write `UART_CAME` to `UART_STATUS` to say that you've read it. Until then there's no room for the next one.", "Each time a line is complete, send it back in reverse. `board` becomes `draob`. A line ends with `\\n`, and so does your answer. No line has more than 32 letters."],
    hints: ["Keep the letters in an array until `\\n` comes.", "An empty line is a line too: the answer is just `\\n`."],
    start: `${HEAD}int main(void) {\n  char line[32];\n  int length = 0;\n\n  while (1) {\n  }\n}\n`,
  },
  {
    id: "orders", n: 12, part: "The serial line", title: "Take orders", xp: 40,
    say: ["`on 3` switches LED 3 on, and `off 3` switches it off. The number is one digit, 0 to 7. The answer is `ok`.", "Anything else, such as `on 9`, `on` or `hello`, changes nothing, and the answer is `what?`. Every order and every answer ends with `\\n`. No order has more than 20 letters."],
    hints: ["Collect the whole line first, then compare it.", "The board has `strlen` and `memcmp`. Check the length as well: `on 33` starts like `on 3`."],
    start: `${HEAD}int main(void) {\n  while (1) {\n  }\n}\n`,
  },
  {
    id: "packet", n: 13, part: "The serial line", title: "Trust nothing", xp: 50,
    say: ["Machines send packets: the byte `0x7E`, a length from 1 to 16, that many bytes of data, and a checksum. The checksum is the sum of the data bytes, of which only the lowest 8 bits count.", "If the checksum is right, send `A` and show the first data byte on the LEDs. If it's wrong, send `N` and leave the LEDs alone. Between packets there may be noise: skip every byte until the next `0x7E`."],
    hints: ["Your program is always waiting for one of four things: the start, the length, data or the checksum. Keep which one in a variable.", "`0x7E` can also be a data byte or a checksum. It only means the start when you're waiting for one."],
    start: `${HEAD}int main(void) {\n  while (1) {\n  }\n}\n`,
  },
  {
    id: "tick", n: 14, part: "Interrupts", title: "A clock of its own", xp: 30,
    say: ["`work()` stands for something slow that can't be stopped. Leave it as it is. **LED 7** changes after each round of it, and has to go on doing so.", "Meanwhile **LED 0** has to change every 0.1 seconds. Put the number of ticks in `TIMER_PERIOD` and `IRQ_TIMER` in `IRQ_ENABLE`. The board then stops your program each time and calls `interrupt()`. Write `IRQ_TIMER` to `IRQ_PENDING` there, or it's called again at once."],
    hints: ["`void interrupt(void)` is a function you write. Nothing in your program calls it: the board does.", "Set `TIMER_PERIOD` and `IRQ_ENABLE` once, before the loop."],
    start: `${HEAD}static void work(void) { wait(23000); }\n\nint main(void) {\n  while (1) {\n    work();\n    LEDS ^= 0x80;\n  }\n}\n`,
  },
  {
    id: "press", n: 15, part: "Interrupts", title: "Too quick to see", xp: 35,
    say: ["Somebody presses **button 0** for only 2 milliseconds. Your program is in `work()` then, which takes 0.4 seconds, and sees nothing.", "Count every press of button 0, and show the count on the LEDs as a binary number, at most half a second later. The other buttons don't count. `IRQ_BUTTON` comes each time a button goes down. This time they don't bounce."],
    hints: ["Count in `interrupt()`. A variable that `interrupt()` changes and `main` reads has to be `volatile`.", "`IRQ_BUTTON` doesn't say which button it was. `BUTTONS` does, if you look at once."],
    start: `${HEAD}static void work(void) { wait(20000); }\n\nint main(void) {\n  while (1) {\n    work();\n  }\n}\n`,
  },
  {
    id: "queue", n: 16, part: "Interrupts", title: "Letters in a queue", xp: 45,
    say: ["Letters come in bursts of up to 40, only 3 milliseconds apart. Your program is in `work()` for 0.1 seconds at a time, and the board holds a single byte until you read it.", "Send every letter back, in the same order. None may be lost."],
    hints: ["`IRQ_RX` comes with each byte. Put it in an array there, and let `main` take it out later.", "Two counters are enough: how many went in, and how many came out. `queue[in++ % 64]` goes round and round."],
    start: `${HEAD}static void work(void) { wait(5000); }\n\nint main(void) {\n  while (1) {\n    work();\n    // send back whatever came in meanwhile\n  }\n}\n`,
  },
  {
    id: "torn", n: 17, part: "Interrupts", title: "Torn in two", xp: 50,
    say: ["A machine moves one step along x and one along y, both at the same moment, 50 times a second. So the two are always equal. `interrupt()` counts the steps, and `main` sends them again and again: `41 41`, `42 42`. But often it says `42 43`.", "Find out why, and mend it. The two numbers must always be equal, and no step may get lost."],
    hints: ["What if the interrupt comes after `x` has been sent and before `y` is read?", "Even two reads right after each other can be split. While `IRQ_ENABLE` is 0 nothing comes between, and one interrupt that happens meanwhile is only put off."],
    start: `${HEAD}static volatile unsigned x, y;\n\nvoid interrupt(void) {\n  IRQ_PENDING = IRQ_TIMER;\n  x++;\n  y++;\n}\n\nint main(void) {\n  TIMER_PERIOD = TICKS_PER_SECOND / 50;\n  IRQ_ENABLE = IRQ_TIMER;\n\n  while (1) {\n    print_int(x);\n    print_char(' ');\n    print_int(y);\n    print_char('\\n');\n  }\n}\n`,
  },
  {
    id: "talk", n: 18, part: "Interrupts", title: "Talk and work", xp: 45,
    say: ["**LED 0** has to change every 10 milliseconds. Every half second, starting at once, this sentence has to go out as well: `All is well on board. Nothing to report.` and a new line.", "But sending it takes 32 milliseconds, and `print` waits all that time. Make both right. The LED may be 1 millisecond early or late."],
    hints: ["There's more than one way. You can send a byte whenever the line happens to be free, or let the timer do the LED.", "`IRQ_TX` comes when a byte has gone out, and the line is free for the next."],
    start: `${HEAD}int main(void) {\n  while (1) {\n    print("All is well on board. Nothing to report.\\n");\n    LEDS ^= 1;\n    wait(500);\n  }\n}\n`,
  },
];
export const taskById = (id: unknown) => TASKS.find((t) => t.id === id);
