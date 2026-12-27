/** lib/firmware/tasks.ts — the graded tasks of /firmware, as learners see them. How each is judged is lib/firmware/judge.ts, on the server. */
export interface Task { id: string; n: number; part: string; title: string; xp: number; /** What to do, in **bold** and `code`. */ say: string[]; /** Help, a bit more each time. */ hints: string[]; start: string }

const HEAD = '#include "board.h"\n\n';
/** What the last two tasks start with. The compiler never sees inside, so it treats switch_to like any function: only ra, tp and the s registers have to survive it. */
const REGS = ["ra", "tp", ...Array.from({ length: 12 }, (_, i) => `s${i}`)], each = (op: string) => REGS.map((r, i) => `${op} ${r},${i * 4}(sp)`).reduce((l, x, i) => l + (i ? (i % 4 ? "; " : ";\"\n        \"") : "") + x, "");
const SWITCH = `#define FRAME 14   // words that switch_to() keeps on a stack\n\nvoid switch_to(unsigned **save, unsigned *load);\n__asm__(".pushsection .text.switch_to,\\"ax\\"\\n"\n        "switch_to: addi sp,sp,-56;"\n        "${each("sw")};"\n        "sw sp,0(a0); mv sp,a1;"\n        "${each("lw")};"\n        "addi sp,sp,56; ret\\n.popsection");\n\n`;
const BUSY = `static void flip(unsigned bit) {\n  IRQ_ENABLE = 0;\n  LEDS ^= bit;\n  IRQ_ENABLE = IRQ_TIMER;\n}\n\n__attribute__((noipa)) static unsigned mix(unsigned x) {\n  x ^= x << 13;\n  x ^= x >> 17;\n  return x ^ (x << 5);\n}\n\n// Works something out twice, side by side. Both have to come out the same.\nstatic void busy(unsigned seed, unsigned bit) {\n  while (1) {\n    unsigned a = seed, b = seed;\n    for (int i = 0; i < 300; i++) { a = mix(a); b = mix(b); }\n    if (a != b) LEDS = 0x80;\n    flip(bit);\n  }\n}\nvoid first(void)  { busy(1234, 1); }\nvoid second(void) { busy(98765, 2); }\n\n`;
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
    start: `${HEAD}int main(void) {\n  // for each byte: wait until the line is free, then write it\n\n  while (1) {}\n}\n`,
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
    start: `${HEAD}int main(void) {\n  while (1) {\n    // collect a line, then send it backwards\n  }\n}\n`,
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
  {
    id: "crossing", n: 19, part: "A small system", title: "The crossing", xp: 45,
    say: ["LED 0 is red, LED 1 amber, LED 2 green, and LED 3 lets people walk. It starts green. When somebody presses **button 0**, amber comes on for 1 second, then red and walk together for 3 seconds, then red alone for 1 second, and then it's green again. Each time, the others are off.", "Green lasts at least 2 seconds. A press that comes too early isn't forgotten: it's served as soon as those 2 seconds are over. A press while it isn't green counts for the next round. Buttons don't bounce here."],
    hints: ["Keep three things: which light it is, since when, and whether somebody has pressed.", "Look at the button all the time, also while a light is on: `wait` would sleep through it. A press is the moment it goes down, not all the time it's held."],
    start: `${HEAD}int main(void) {\n  LEDS = 4;   // green\n\n  while (1) {\n  }\n}\n`,
  },
  {
    id: "dimmer", n: 20, part: "A small system", title: "Dimmer by wire", xp: 45,
    say: ["A digit comes in over the serial line, and **LED 0** shines at that many tenths of full brightness: `0` is off, `5` is lit half the time, and `9` nine tenths of it. It stays like that until the next digit. Everything else that comes in is ignored.", "As in Half-light, a whole cycle takes at most 500 ticks, and nobody may see it flicker while a digit comes in. It starts off."],
    hints: ["Look at the clock and at `UART_STATUS` in the same loop, and never wait for either.", "This CPU can't divide, so `%` takes about 100 ticks, and that's too slow for the finest steps. Remember when the cycle began instead: `if (now - began >= 500) began += 500;`"],
    start: `${HEAD}int main(void) {\n  while (1) {\n  }\n}\n`,
  },
  {
    id: "seconds", n: 21, part: "A small system", title: "Keep time", xp: 40,
    say: ["Send the time once a second, as minutes and seconds: `0:01`, `0:02`, and so on, each with a new line. After `0:59` comes `1:00`.", "Each one has to leave within 2 milliseconds of its second, also after a minute. So no error may add up."],
    hints: ["`wait(TICKS_PER_SECOND)` waits a second, but sending takes time as well, and that comes on top.", "Count from the last second, not from now: `next += TICKS_PER_SECOND`."],
    start: `${HEAD}int main(void) {\n  unsigned seconds = 0;\n\n  while (1) {\n    wait(TICKS_PER_SECOND);\n    seconds++;\n    print_int(seconds);\n    print_char('\\n');\n  }\n}\n`,
  },
  {
    id: "wires", n: 22, part: "A small system", title: "Three wires", xp: 55,
    say: ["Chips often talk over three wires, called SPI. Here they're LEDs: **LED 0** is the clock, **LED 1** the data and **LED 2** says that a byte is on its way. All start off.", "Pass on each byte that comes in over the serial line. Switch LED 2 on. For each of the eight bits, the highest first, put the bit on LED 1 while the clock is off, then switch the clock on, then off. At the end, switch LED 2 off. Whoever listens reads the data at the moment the clock goes on, and it mustn't change while the clock is on."],
    hints: ["`(byte >> 7) & 1` is the highest bit. `byte <<= 1` brings up the next.", "Change one LED at a time: `LEDS |= 2;` or `LEDS &= ~2;`."],
    start: `${HEAD}int main(void) {\n  while (1) {\n  }\n}\n`,
  },
  {
    id: "pause", n: 23, part: "A small system", title: "Two programs, one CPU", xp: 65,
    say: ["`first` and `second` both run for ever, and each thinks it has the computer to itself. Leave them as they are, and write `pause`: while one of them waits, the other one runs.", "`switch_to` is there already. It puts the registers on the stack, notes in `*save` where they are, and goes on with whatever it finds at `load`. Each program needs a stack of its own, and `stack` is for `second`. Before a program has ever run, you put there what `switch_to` expects: `FRAME` words, of which the first is the address to go on from."],
    hints: ["`unsigned *top = &stack[200 - FRAME]; top[0] = (unsigned)second;` prepares the second program. `switch_to(&somewhere, top)` starts it.", "`pause` notes until when this program waits, and looks for one whose time has come. That can be the same one again, and then there's nothing to switch."],
    start: `${HEAD}${SWITCH}unsigned stack[200];   // for second. first has the board's own\n\nvoid pause(unsigned ticks) {\n  wait(ticks);   // let the other program run instead\n}\n\nvoid first(void)  { while (1) { LEDS ^= 1; pause(15000); } }\nvoid second(void) { while (1) { LEDS ^= 2; pause(35000); } }\n\nint main(void) {\n  first();\n}\n`,
  },
  {
    id: "turns", n: 24, part: "A small system", title: "Take turns", xp: 80,
    say: ["Now the programs don't cooperate: neither ever pauses. The timer has to take the CPU away from one and give it to the other, every 20 milliseconds or so, without either of them noticing. That's what an operating system does.", "Leave `first`, `second` and what's above them as they are. When `interrupt()` calls `switch_to`, the other program goes on where its own `interrupt()` was stopped. A program that has never run has no such place, so start it at `begin`: that ends the interrupt and jumps to the address in `tp` less 4. **LED 7** comes on if a program finds that its numbers have changed behind its back."],
    hints: ["Word 0 of the frame is where `switch_to` goes on, and word 1 is `tp`. So for `second`: `top[0] = (unsigned)begin; top[1] = (unsigned)second + 4;`", "`main` can prepare `second`, start the timer and then simply call `first`."],
    start: `${HEAD}${SWITCH}// Ends an interrupt, and goes on at tp - 4.\nvoid begin(void);\n__asm__(".pushsection .text.begin,\\"ax\\"\\n"\n        "begin: jalr x0,-4(tp)\\n.popsection");\n\n${BUSY}unsigned stack[200];   // for second. first has the board's own\n\nvoid interrupt(void) {\n  IRQ_PENDING = IRQ_TIMER;\n  // give the CPU to the other program\n}\n\nint main(void) {\n  first();\n}\n`,
  },
];
export const taskById = (id: unknown) => TASKS.find((t) => t.id === id);
