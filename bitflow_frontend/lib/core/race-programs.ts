/**
 * lib/core/race-programs.ts — the eight programs CPUs race on, one more each week of a season (lib/core/season.ts). Every
 * one leans on something different, so no single trick wins them all. RV32I assembly (lib/riscv/asm.ts); lib/core/race.ts
 * adds the ending. Their results go to memory, so the whole answer is checked. Self-check: scripts/race.check.ts.
 */
import type { RaceProgram } from "@/lib/core/race";

export const RACE_PROGRAMS: RaceProgram[] = [
  { id: "sum", name: "Array sum", about: "Add up 200 words and keep the smallest and largest. Every load is used at once.", src: `
    addi s0, x0, 0          # fill 200 words with a pattern
    addi s1, x0, 800
    li   t0, 0x2545f491
fill:
    slli t1, t0, 13
    xor  t0, t0, t1
    srli t1, t0, 17
    xor  t0, t0, t1
    slli t1, t0, 5
    xor  t0, t0, t1
    sw   t0, 0(s0)
    addi s0, s0, 4
    bne  s0, s1, fill
    addi a3, x0, 4          # four passes
pass:
    addi a0, x0, 0
    li   a1, 0x7fffffff
    li   a2, 0x80000000
    addi s0, x0, 0
add:
    lw   t0, 0(s0)
    add  a0, a0, t0
    bge  t0, a1, notmin
    mv   a1, t0
notmin:
    bge  a2, t0, notmax
    mv   a2, t0
notmax:
    addi s0, s0, 4
    bne  s0, s1, add
    sw   a0, 800(x0)
    sw   a1, 804(x0)
    sw   a2, 808(x0)
    addi a3, a3, -1
    bnez a3, pass` },
  { id: "sort", name: "Insertion sort", about: "Sort 44 numbers. Branches that are hard to guess.", src: `
    addi s1, x0, 176
    addi s0, x0, 0
    li   t0, 0x1f3d5b79
fill:
    slli t1, t0, 13
    xor  t0, t0, t1
    srli t1, t0, 17
    xor  t0, t0, t1
    slli t1, t0, 5
    xor  t0, t0, t1
    srai t2, t0, 16
    sw   t2, 0(s0)
    addi s0, s0, 4
    bne  s0, s1, fill
    addi s0, x0, 4
outer:
    lw   t0, 0(s0)
    mv   t1, s0
inner:
    lw   t2, -4(t1)
    bge  t0, t2, place
    sw   t2, 0(t1)
    addi t1, t1, -4
    bnez t1, inner
place:
    sw   t0, 0(t1)
    addi s0, s0, 4
    bne  s0, s1, outer` },
  { id: "matrix", name: "Matrix product", about: "Multiply two 6 x 6 matrices. RV32I has no multiply, so it's shifts and adds.", src: `
    addi s0, x0, 0          # A at 0, B at 144, C at 288
    addi t0, x0, 7
fill:
    andi t1, t0, 63
    sw   t1, 0(s0)
    slli t2, t0, 2
    add  t0, t0, t2
    addi t0, t0, 3
    addi s0, s0, 4
    addi t3, x0, 288
    bne  s0, t3, fill
    addi s0, x0, 0          # i, as a byte offset of the row
row:
    addi s1, x0, 0          # j
col:
    addi s2, x0, 0          # the sum
    mv   a0, s0
    addi a1, s1, 144
    addi s3, x0, 6
dot:
    lw   t0, 0(a0)
    lw   t1, 0(a1)
mul:
    andi t2, t1, 1
    beqz t2, even
    add  s2, s2, t0
even:
    slli t0, t0, 1
    srli t1, t1, 1
    bnez t1, mul
    addi a0, a0, 4
    addi a1, a1, 24
    addi s3, s3, -1
    bnez s3, dot
    add  t0, s0, s1
    sw   s2, 288(t0)
    addi s1, s1, 4
    addi t0, x0, 24
    bne  s1, t0, col
    addi s0, s0, 24
    addi t0, x0, 144
    bne  s0, t0, row` },
  { id: "crc", name: "CRC-32", about: "The checksum of a 36-word message, one bit at a time.", src: `
    addi s0, x0, 0
    addi s1, x0, 144
    li   t0, 0x6d2b79f5
fill:
    addi t0, t0, 1021
    slli t1, t0, 7
    xor  t0, t0, t1
    sw   t0, 0(s0)
    addi s0, s0, 4
    bne  s0, s1, fill
    addi a0, x0, -1
    li   a1, 0xedb88320
    addi s0, x0, 0
word:
    lw   t0, 0(s0)
    xor  a0, a0, t0
    addi t1, x0, 32
bit:
    andi t2, a0, 1
    srli a0, a0, 1
    beqz t2, zero
    xor  a0, a0, a1
zero:
    addi t1, t1, -1
    bnez t1, bit
    sw   a0, 144(s0)
    addi s0, s0, 4
    bne  s0, s1, word
    xori a0, a0, -1
    sw   a0, 288(x0)` },
  { id: "sieve", name: "Prime sieve", about: "Every prime below 900. Mostly stores.", src: `
    addi s0, x0, 2
    addi s1, x0, 900
outer:
    slli t0, s0, 2
    lw   t1, 0(t0)
    bnez t1, next
    slli t2, s0, 3
    slli t3, s1, 2
    bge  t2, t3, next
    addi t4, x0, 1
cross:
    sw   t4, 0(t2)
    add  t2, t2, t0
    blt  t2, t3, cross
next:
    addi s0, s0, 1
    addi t5, x0, 31
    bne  s0, t5, outer
    addi a0, x0, 0
    addi s0, x0, 8
    slli s1, s1, 2
count:
    lw   t1, 0(s0)
    sltiu t1, t1, 1
    add  a0, a0, t1
    addi s0, s0, 4
    bne  s0, s1, count
    sw   a0, 0(s0)` },
  { id: "list", name: "Linked list", about: "Follow 64 nodes scattered in memory, round and round. Each address comes from the load before it.", src: `
    addi s0, x0, 0          # node i sits at 8 * (37 i mod 64) and points at node i + 1
    addi s1, x0, 0
build:
    addi s2, s1, 37
    andi s2, s2, 63
    slli t0, s1, 3
    slli t1, s2, 3
    sw   t1, 0(t0)
    slli t2, s0, 4
    xori t2, t2, 85
    sw   t2, 4(t0)
    mv   s1, s2
    addi s0, s0, 1
    addi t3, x0, 64
    bne  s0, t3, build
    addi a0, x0, 0
    addi a1, x0, 0
    addi t4, x0, 960
walk:
    lw   t0, 4(a0)
    lw   a0, 0(a0)
    add  a1, a1, t0
    addi t4, t4, -1
    bnez t4, walk
    sw   a1, 512(x0)
    sw   a0, 516(x0)` },
  { id: "fib", name: "Recursive Fibonacci", about: "fib(13) the slow way: 753 calls and returns through a stack.", src: `
    li   sp, 4000
    addi a0, x0, 13
    jal  ra, fib
    sw   a0, 0(x0)
    j    out
fib:
    addi t0, x0, 2
    blt  a0, t0, leaf
    addi sp, sp, -12
    sw   ra, 0(sp)
    sw   a0, 4(sp)
    addi a0, a0, -1
    jal  ra, fib
    sw   a0, 8(sp)
    lw   a0, 4(sp)
    addi a0, a0, -2
    jal  ra, fib
    lw   t0, 8(sp)
    add  a0, a0, t0
    lw   ra, 0(sp)
    addi sp, sp, 12
leaf:
    ret
out:` },
  { id: "life", name: "Game of Life", about: "Five generations of a 32 x 32 world, 32 cells at a time. Nearly all arithmetic.", src: `
    addi s0, x0, 128
    li   t0, 0x9e3779b9
seed:
    slli t1, t0, 13
    xor  t0, t0, t1
    srli t1, t0, 17
    xor  t0, t0, t1
    slli t1, t0, 5
    xor  t0, t0, t1
    srli t1, t0, 3
    and  t1, t1, t0
    addi s0, s0, -4
    sw   t1, 0(s0)
    bnez s0, seed
    addi s2, x0, 5
generation:
    addi s0, x0, 0
next:
    addi t0, s0, -4
    andi t0, t0, 127
    lw   a0, 0(t0)
    lw   a1, 0(s0)
    addi t0, s0, 4
    andi t0, t0, 127
    lw   a2, 0(t0)
    slli t1, a0, 1
    srli t2, a0, 31
    or   t1, t1, t2
    srli t2, a0, 1
    slli t3, a0, 31
    or   t2, t2, t3
    xor  t3, t1, t2
    xor  a3, t3, a0
    and  t3, t3, a0
    and  a4, t1, t2
    or   a4, a4, t3
    slli t1, a2, 1
    srli t2, a2, 31
    or   t1, t1, t2
    srli t2, a2, 1
    slli t3, a2, 31
    or   t2, t2, t3
    xor  t3, t1, t2
    xor  a5, t3, a2
    and  t3, t3, a2
    and  a6, t1, t2
    or   a6, a6, t3
    slli t1, a1, 1
    srli t2, a1, 31
    or   t1, t1, t2
    srli t2, a1, 1
    slli t3, a1, 31
    or   t2, t2, t3
    xor  t4, t1, t2
    and  t5, t1, t2
    xor  t3, a3, a5
    xor  t0, t3, t4
    and  t3, t3, t4
    and  t6, a3, a5
    or   t6, t6, t3
    xor  t1, a4, a6
    xor  t2, t5, t6
    xor  t1, t1, t2
    and  t2, a4, a6
    and  t3, t5, t6
    or   t2, t2, t3
    xori t2, t2, -1
    and  t1, t1, t2
    or   t0, t0, a1
    and  t1, t1, t0
    sw   t1, 128(s0)
    addi s0, s0, 4
    addi t0, x0, 128
    bne  s0, t0, next
    addi s0, x0, 0
    addi t1, x0, 128
copy:
    lw   t0, 128(s0)
    sw   t0, 0(s0)
    addi s0, s0, 4
    bne  s0, t1, copy
    addi s2, s2, -1
    bnez s2, generation` },
];
