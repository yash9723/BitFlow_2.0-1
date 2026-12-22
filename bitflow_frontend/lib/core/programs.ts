/**
 * lib/core/programs.ts — what the computer on /core runs: four programs in RV32I assembly (lib/riscv/asm.ts), for the
 * memory map in lib/core/machine.ts, with the colours each one is drawn in and an autopilot that plays the games until
 * someone takes over. Self-check: scripts/core.check.ts (they assemble, fit, stay in their memory and in their time).
 *
 * All of them: s10 = screen, s11 = buttons and the rest; `sw x0, 12(s11)` ends a frame.
 */
import { BUTTON, SIDE } from "@/lib/core/machine";

/** Frames a second the programs are written for. A slower CPU makes a slower game, never a jerky one. */
export const FPS = 20;

export interface Program {
  id: string; name: string; about: string; controls: string;
  /** 16 colours, 0 first (the dark screen). */
  colours: string[];
  /** What the score box counts, or null when the program doesn't keep one. */
  score: string | null;
  src: string;
  /** Buttons to hold, given the screen: how the program plays itself. */
  autopilot?: (screen: Uint8Array) => number;
}

const GAME = ["#07090c", "#3b4654", "#5a6675", "#0f7a46", "#8a5a2b", "#2c333d", "#aab4c0", "#f4f7fa",
  "#ff4d5e", "#ff9a3d", "#ffe066", "#00e87a", "#4db8ff", "#a78bfa", "#ff6bcb", "#ffc9a3"];
const WHEEL = ["#1b0b3b", "#3a0f63", "#64148a", "#9a1b93", "#cf2a82", "#f04a62", "#ff7a45", "#ffb03a",
  "#ffe066", "#c8f05c", "#6fe07a", "#1fc79a", "#12a5b8", "#1779c4", "#2a4fb8", "#231f73"];

const SNAKE = `# Snake. The body is a ring of pixel addresses in data memory.
# s0 head and s1 tail (ring offsets), s2 head pixel, s3 step in bytes,
# s4 pixels still to grow, s5 frames until the next move, s6 next step, s7 score
start:
    li   s10, 0x2000
    li   s11, 0x4000
    mv   t0, s10
    li   t1, 0x3000
clear:
    sw   x0, 0(t0)
    addi t0, t0, 4
    bne  t0, t1, clear

    addi t2, x0, 1          # the wall: top and bottom rows
    addi t3, x0, 32
    mv   t0, s10
    li   t4, 0x2f80
rows:
    sw   t2, 0(t0)
    sw   t2, 0(t4)
    addi t0, t0, 4
    addi t4, t4, 4
    addi t3, t3, -1
    bnez t3, rows
    addi t3, x0, 32         # then the two sides
    mv   t0, s10
sides:
    sw   t2, 0(t0)
    sw   t2, 124(t0)
    addi t0, t0, 128
    addi t3, t3, -1
    bnez t3, sides

    li   s2, 0x2820         # one pixel of snake, about to grow
    addi t0, x0, 10
    sw   t0, 0(s2)
    addi s0, x0, 0
    addi s1, x0, 0
    sw   s2, 0(s0)
    addi s3, x0, 4          # heading right
    mv   s6, s3
    addi s4, x0, 4
    addi s5, x0, 2
    addi s7, x0, 0
    sw   x0, 16(s11)
    jal  ra, food

loop:
    sw   x0, 12(s11)        # wait for the next frame
    lw   t0, 0(s11)         # buttons
    andi t1, s3, 127        # 0 while moving up or down
    beqz t1, upright
    andi t1, t0, 1          # moving sideways: up or down may turn it
    beqz t1, notup
    addi s6, x0, -128
notup:
    andi t1, t0, 2
    beqz t1, steered
    addi s6, x0, 128
    j    steered
upright:
    andi t1, t0, 4
    beqz t1, notleft
    addi s6, x0, -4
notleft:
    andi t1, t0, 8
    beqz t1, steered
    addi s6, x0, 4
steered:
    addi s5, s5, -1
    bnez s5, loop
    addi s5, x0, 2

    mv   s3, s6
    add  t0, s2, s3         # the pixel ahead
    lw   t1, 0(t0)
    addi a1, x0, 0
    beqz t1, move
    addi t2, x0, 8
    bne  t1, t2, dead       # a wall, or itself
    addi a1, x0, 1          # food
    addi s7, s7, 1
    sw   s7, 16(s11)
    addi s4, s4, 2
move:
    addi t2, x0, 11         # the old head turns into body
    sw   t2, 0(s2)
    mv   s2, t0
    addi t2, x0, 10
    sw   t2, 0(s2)
    addi s0, s0, 4
    slli s0, s0, 20         # wrap the ring at 4096 bytes
    srli s0, s0, 20
    sw   s2, 0(s0)
    beqz s4, trim
    addi s4, s4, -1
    j    eaten
trim:
    lw   t1, 0(s1)          # the tail leaves its pixel
    sw   x0, 0(t1)
    addi s1, s1, 4
    slli s1, s1, 20
    srli s1, s1, 20
eaten:
    beqz a1, loop
    jal  ra, food
    j    loop

food:                       # try random pixels until one is empty
    lw   t0, 4(s11)
    andi t1, t0, 1023
    slli t1, t1, 2
    add  t1, t1, s10
    lw   t2, 0(t1)
    bnez t2, food
    addi t2, x0, 8
    sw   t2, 0(t1)
    ret

dead:                       # fade from the tail to the head, then again
    sw   x0, 12(s11)
    lw   t1, 0(s1)
    addi t2, x0, 2
    sw   t2, 0(t1)
    beq  s1, s0, over
    addi s1, s1, 4
    slli s1, s1, 20
    srli s1, s1, 20
    j    dead
over:
    addi t0, x0, 20
pause:
    sw   x0, 12(s11)
    addi t0, t0, -1
    bnez t0, pause
    j    start
`;

const BREAKOUT = `# Breakout. s0 paddle x, s1 s2 ball x y, s3 s4 its direction,
# s5 lives, s6 frames until the ball moves, s7 score, s8 bricks left
start:
    li   s10, 0x2000
    li   s11, 0x4000
    addi s5, x0, 3
    addi s7, x0, 0
    sw   x0, 16(s11)
wall:
    mv   t0, s10            # clear the screen
    li   t1, 0x3000
clear:
    sw   x0, 0(t0)
    addi t0, t0, 4
    bne  t0, t1, clear
    addi s8, x0, 40         # five rows of eight bricks, three pixels wide
    addi t0, s10, 384
    addi t1, x0, 8          # each row its own colour
bricks:
    addi t2, x0, 8
brick:
    sw   t1, 0(t0)
    sw   t1, 4(t0)
    sw   t1, 8(t0)
    addi t0, t0, 16
    addi t2, t2, -1
    bnez t2, brick
    addi t1, t1, 1
    addi t3, x0, 13
    bne  t1, t3, bricks
serve:
    li   t0, 0x2f00         # wipe the paddle's row
    addi t1, x0, 32
wipe:
    sw   x0, 0(t0)
    addi t0, t0, 4
    addi t1, t1, -1
    bnez t1, wipe
    addi s0, x0, 13
    addi t2, x0, 7
    li   t0, 0x2f34
    sw   t2, 0(t0)
    sw   t2, 4(t0)
    sw   t2, 8(t0)
    sw   t2, 12(t0)
    sw   t2, 16(t0)
    sw   t2, 20(t0)
    addi s1, x0, 16
    addi s2, x0, 20
    addi s3, x0, 1
    lw   t0, 4(s11)         # left or right, by chance
    andi t0, t0, 1
    beqz t0, down
    addi s3, x0, -1
down:
    addi s4, x0, 1
    addi s6, x0, 20

loop:
    sw   x0, 12(s11)
    lw   t0, 0(s11)
    li   t3, 0x2f00
    slli t1, s0, 2
    add  t3, t3, t1         # the paddle's first pixel
    addi t2, x0, 7
    andi t1, t0, 4
    beqz t1, notleft
    beqz s0, notleft
    sw   x0, 20(t3)
    sw   t2, -4(t3)
    addi s0, s0, -1
    j    ball
notleft:
    andi t1, t0, 8
    beqz t1, ball
    addi t1, x0, 26
    beq  s0, t1, ball
    sw   x0, 0(t3)
    sw   t2, 24(t3)
    addi s0, s0, 1

ball:
    addi s6, s6, -1
    bnez s6, loop
    addi s6, x0, 1
    addi t0, x0, 20         # faster once half the wall is gone
    blt  s8, t0, erase
    addi s6, x0, 2
erase:
    mv   a0, s1
    mv   a1, s2
    jal  ra, pixel
    sw   x0, 0(a0)
    add  t0, s1, s3         # bounce off the sides
    addi t1, x0, 32
    bltu t0, t1, inside
    sub  s3, x0, s3
    add  t0, s1, s3
inside:
    add  t1, s2, s4         # and off the top
    bge  t1, x0, below
    addi s4, x0, 1
    add  t1, s2, s4
below:
    addi t2, x0, 30
    blt  t1, t2, free
    sub  t3, t0, s0         # the paddle's row: where did it hit?
    addi t2, x0, 6
    bgeu t3, t2, lost
    addi s4, x0, -1
    add  t1, s2, s4
    addi s3, x0, 1
    addi t2, x0, 3
    bge  t3, t2, free
    addi s3, x0, -1
free:
    mv   a0, t0
    mv   a1, t1
    jal  ra, pixel
    lw   t2, 0(a0)
    beqz t2, go
    slli t3, a1, 7          # a brick: find its first pixel and clear three
    add  t3, t3, s10
    andi t4, t0, 28
    slli t4, t4, 2
    add  t3, t3, t4
    sw   x0, 0(t3)
    sw   x0, 4(t3)
    sw   x0, 8(t3)
    addi s7, s7, 1
    sw   s7, 16(s11)
    addi s8, s8, -1
    sub  s4, x0, s4
    beqz s8, wall
    j    draw               # bounce where it is
go:
    mv   s1, t0
    mv   s2, t1
draw:
    mv   a0, s1
    mv   a1, s2
    jal  ra, pixel
    addi t2, x0, 15
    sw   t2, 0(a0)
    j    loop

pixel:                      # a0 x, a1 y: a0 the address of that pixel
    slli t5, a1, 5
    add  a0, a0, t5
    slli a0, a0, 2
    add  a0, a0, s10
    ret

lost:
    addi t0, x0, 15
pause:
    sw   x0, 12(s11)
    addi t0, t0, -1
    bnez t0, pause
    addi s5, s5, -1
    bnez s5, serve
    j    start
`;

const LIFE = `# Game of Life, 32 cells at a time: each row is one word, and the
# neighbours of all its cells are added up together, bit by bit.
# s0 row, s1 generation, s2 generations left, s3 newborn colour
start:
    li   s10, 0x2000
    li   s11, 0x4000
    mv   t0, s10
    li   t1, 0x3000
clear:
    sw   x0, 0(t0)
    addi t0, t0, 4
    bne  t0, t1, clear
    addi s0, x0, 128        # a random start, one cell in four alive
seed:
    addi s0, s0, -4
    lw   t0, 4(s11)
    lw   t1, 4(s11)
    and  t0, t0, t1
    sw   x0, 0(s0)          # what is on the screen: nothing yet
    sw   t0, 128(s0)        # what comes next
    bnez s0, seed
    addi s1, x0, 0
    addi s2, x0, 400

show:                       # draw only the cells that changed
    srli t0, s1, 3          # cells keep the colour of the time they were born
    andi t0, t0, 7
    addi s3, t0, 8
    addi s0, x0, 0
    mv   a0, s10
line:
    lw   t0, 0(s0)
    lw   t1, 128(s0)
    sw   t1, 0(s0)
    xor  t2, t0, t1
    beqz t2, same
    mv   a1, a0
cell:
    andi t3, t2, 1
    beqz t3, skip
    andi t3, t1, 1
    beqz t3, dot
    mv   t3, s3
dot:
    sw   t3, 0(a1)
skip:
    srli t1, t1, 1
    srli t2, t2, 1
    addi a1, a1, 4
    bnez t2, cell
same:
    addi a0, a0, 128
    addi s0, s0, 4
    addi t0, x0, 128
    bne  s0, t0, line

    sw   x0, 12(s11)
    sw   x0, 12(s11)
    addi s1, s1, 1
    sw   s1, 16(s11)
    addi s2, s2, -1
    beqz s2, start
    lw   t0, 0(s11)         # any button: start again
    bnez t0, start

    addi s0, x0, 0
next:
    addi t0, s0, -4         # the rows above and below, wrapping round
    andi t0, t0, 127
    lw   a0, 0(t0)
    lw   a1, 0(s0)
    addi t0, s0, 4
    andi t0, t0, 127
    lw   a2, 0(t0)

    slli t1, a0, 1          # above: left, middle and right neighbours
    srli t2, a0, 31
    or   t1, t1, t2
    srli t2, a0, 1
    slli t3, a0, 31
    or   t2, t2, t3
    xor  t3, t1, t2
    xor  a3, t3, a0         # a3 ones, a4 twos
    and  t3, t3, a0
    and  a4, t1, t2
    or   a4, a4, t3

    slli t1, a2, 1          # below: the same
    srli t2, a2, 31
    or   t1, t1, t2
    srli t2, a2, 1
    slli t3, a2, 31
    or   t2, t2, t3
    xor  t3, t1, t2
    xor  a5, t3, a2         # a5 ones, a6 twos
    and  t3, t3, a2
    and  a6, t1, t2
    or   a6, a6, t3

    slli t1, a1, 1          # beside it: left and right
    srli t2, a1, 31
    or   t1, t1, t2
    srli t2, a1, 1
    slli t3, a1, 31
    or   t2, t2, t3
    xor  t4, t1, t2         # t4 ones, t5 twos
    and  t5, t1, t2

    xor  t3, a3, a5         # all the ones together: t0, carrying t6 twos
    xor  t0, t3, t4
    and  t3, t3, t4
    and  t6, a3, a5
    or   t6, t6, t3

    xor  t1, a4, a6         # exactly one two means 2 or 3 neighbours
    xor  t2, t5, t6
    xor  t1, t1, t2
    and  t2, a4, a6
    and  t3, t5, t6
    or   t2, t2, t3
    xori t2, t2, -1
    and  t1, t1, t2
    or   t0, t0, a1         # 3 neighbours, or 2 and alive already
    and  t1, t1, t0
    sw   t1, 128(s0)
    addi s0, s0, 4
    addi t0, x0, 128
    bne  s0, t0, next
    j    show
`;

const PLASMA = `# Plasma: three waves added together, drawn every fourth row at a time.
# s0 time, s1 s2 where you have moved it to, s3 row, s4 which rows this frame
start:
    li   s10, 0x2000
    li   s11, 0x4000
    addi s0, x0, 0
    addi s1, x0, 0
    addi s2, x0, 0
    addi s4, x0, 0
frame:
    lw   t0, 0(s11)         # the arrows move the waves
    andi t1, t0, 4
    sub  s1, s1, t1
    andi t1, t0, 8
    srli t1, t1, 1
    add  s1, s1, t1
    andi t1, t0, 1
    slli t1, t1, 2
    sub  s2, s2, t1
    andi t1, t0, 2
    slli t1, t1, 1
    add  s2, s2, t1

    mv   s3, s4
row:
    slli a0, s3, 7
    add  a0, a0, s10        # a0 pixel, a1 end of the row
    addi a1, a0, 128
    slli t0, s3, 2          # the wave down the screen is the same all along a row
    add  t0, t0, s2
    slli t1, s0, 1
    add  t0, t0, t1
    andi a2, t0, 63
    andi t1, a2, 32
    beqz t1, rising
    xori a2, a2, 63
rising:
    srli t1, s0, 2
    add  a2, a2, t1
    add  a3, s1, s0         # a3 the wave across, a4 the slanted one
    slli a4, s3, 1
    sub  a4, a4, s0
    add  a4, a4, s2
pixel:
    andi t0, a3, 63         # a triangle wave: 0 up to 31 and back
    andi t1, t0, 32
    beqz t1, up1
    xori t0, t0, 63
up1:
    andi t2, a4, 63
    andi t1, t2, 32
    beqz t1, up2
    xori t2, t2, 63
up2:
    add  t0, t0, t2
    add  t0, t0, a2
    srli t0, t0, 2
    sw   t0, 0(a0)          # the screen keeps the low four bits
    addi a3, a3, 4
    addi a4, a4, 2
    addi a0, a0, 4
    bne  a0, a1, pixel
    addi s3, s3, 4
    addi t0, x0, 32
    blt  s3, t0, row

    addi s4, s4, 1
    andi s4, s4, 3
    addi s0, s0, 1
    sw   x0, 12(s11)
    j    frame
`;

/** Snake: the shortest way to the food round everything solid, or whichever way has the most room. */
function playSnake(screen: Uint8Array): number {
  const head = screen.indexOf(10), food = screen.indexOf(8);
  if (head < 0 || food < 0) return 0;
  const ways = [[-SIDE, BUTTON.up], [SIDE, BUTTON.down], [-1, BUTTON.left], [1, BUTTON.right]] as const;
  const free = (p: number) => screen[p] === 0 || screen[p] === 8;
  let best = 0, room = -1;
  for (const [step, button] of ways) {
    if (!free(head + step)) continue;
    // Spread out from the pixel ahead: how far is the food, and how much space is there at all?
    const seen = new Uint8Array(SIDE * SIDE), queue = [head + step];
    let far = 0, reach = Infinity;
    seen[head] = seen[head + step] = 1;
    for (let from = 0; from < queue.length; far++) {
      for (const end = queue.length; from < end; from++) {
        if (queue[from] === food) reach = Math.min(reach, far);
        for (const [s] of ways) { const q = queue[from] + s; if (!seen[q] && free(q)) { seen[q] = 1; queue.push(q); } }
      }
    }
    const length = screen.reduce((n, c) => n + (c === 11 ? 1 : 0), 0);
    const score = reach < Infinity && queue.length > length ? 10_000 - reach : queue.length;
    if (score > room) { room = score; best = button; }
  }
  return best;
}

/** Breakout: stay under the ball. */
function playBreakout(screen: Uint8Array): number {
  const ball = screen.indexOf(15), paddle = screen.indexOf(7, 30 * SIDE) - 30 * SIDE;
  if (ball < 0 || paddle < 0) return 0;
  const off = (ball % SIDE) - paddle;                    // 0..5 is over the paddle; which half it lands on sets its way back
  const want = Math.floor(ball / SIDE) % 2 ? 1 : 4;
  return off < want ? BUTTON.left : off > want ? BUTTON.right : 0;
}

export const PROGRAMS: Program[] = [
  { id: "snake", name: "Snake", about: "Eat, grow, and don't hit the wall or yourself.", controls: "Arrow keys or WASD turn it.", score: "Eaten", colours: GAME, src: SNAKE, autopilot: playSnake },
  { id: "breakout", name: "Breakout", about: "Forty bricks, three balls. It speeds up halfway.", controls: "Left and right move the paddle.", score: "Bricks", colours: GAME, src: BREAKOUT, autopilot: playBreakout },
  { id: "life", name: "Game of Life", about: "Every row is one 32-bit register, so 32 cells are worked out at once.", controls: "Any button starts a new world.", score: "Generation", colours: GAME, src: LIFE },
  { id: "plasma", name: "Plasma", about: "Three triangle waves added together, without a single multiplication.", controls: "Arrow keys push the waves about.", score: null, colours: WHEEL, src: PLASMA },
];
