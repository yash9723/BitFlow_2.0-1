/** lib/firmware/examples.ts — the programs /firmware opens with. They come already compiled (examples.json, from scripts/make-firmware.ts), so anyone can run them. None is the answer to a task. */
export interface Example { id: string; name: string; about: string; source: string }
export const EXAMPLES: Example[] = [
  {
    id: "glow", name: "A wave of light", about: "Eight LEDs, each a bit behind the one before. They can only be on or off, so the program switches them hundreds of times a second and your eye does the rest.",
    source: `#include "board.h"

// How bright each step of a wave is, 0 to 31. Eyes notice small
// differences in the dark, so the dim end changes slowly.
static const uint8_t wave[32] = {
  0, 0, 0, 1, 1, 2, 3, 4, 6, 8, 11, 14, 18, 22, 26, 31,
  31, 26, 22, 18, 14, 11, 8, 6, 4, 3, 2, 1, 1, 0, 0, 0,
};

int main(void) {
  print("Look at the LEDs.\\n");

  while (1) {
    unsigned now = TIME;
    unsigned step = now / 3000;          // where the wave is
    unsigned level = (now / 16) & 31;    // counts 0 to 31, fast
    unsigned on = 0;

    for (int i = 0; i < 8; i++)
      if (wave[(step + i * 3) & 31] > level) on |= 1u << i;

    LEDS = on;
  }
}
`,
  },
  {
    id: "loud", name: "Type to it", about: "Type something under the board. Each letter interrupts the program, which sends it back in capitals. LED 0 keeps blinking meanwhile, without noticing.",
    source: `#include "board.h"

// Letters wait here between arriving and being answered.
static volatile char line[16];
static volatile unsigned put, got;

// The board calls this the moment something happens.
void interrupt(void) {
  if (IRQ_PENDING & IRQ_RX) {
    IRQ_PENDING = IRQ_RX;
    line[put++ & 15] = UART_DATA;
    UART_STATUS = UART_CAME;             // I've read it
  }
  if (IRQ_PENDING & IRQ_TIMER) {
    IRQ_PENDING = IRQ_TIMER;
    LEDS ^= 1;
  }
}

int main(void) {
  TIMER_PERIOD = TICKS_PER_SECOND / 4;
  IRQ_ENABLE = IRQ_RX | IRQ_TIMER;
  print("Type something and press Enter.\\n");

  while (1) {
    if (got == put) continue;            // nothing yet
    char c = line[got++ & 15];
    if (c >= 'a' && c <= 'z') c -= 32;
    print_char(c);
  }
}
`,
  },
  {
    id: "react", name: "How fast are you?", about: "Wait until all the LEDs light up, then press any button on the board as fast as you can.",
    source: `#include "board.h"

int main(void) {
  unsigned best = 9999, luck = 12345;

  print("When every LED lights up, press a button.\\n");
  while (1) {
    // Somewhere between 1 and 4 seconds, different every time.
    luck = luck * 1103515245 + 12345 + TIME;
    unsigned pause = TICKS_PER_SECOND;
    pause += (luck >> 8) % (3 * TICKS_PER_SECOND);
    unsigned start = TIME;
    bool early = false;

    LEDS = 0;
    while (TIME - start < pause)
      if (BUTTONS) early = true;
    if (early) {
      print("Too early!\\n");
      while (BUTTONS) {}
      continue;
    }

    LEDS = 0xFF;
    start = TIME;
    while (!BUTTONS) {}
    unsigned ms = (TIME - start) / (TICKS_PER_SECOND / 1000);

    if (ms < best) best = ms;
    print_int(ms);
    print(" ms. Best: ");
    print_int(best);
    print(" ms.\\n");
    while (BUTTONS) {}
  }
}
`,
  },
];
