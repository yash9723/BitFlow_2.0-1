/* What the compiler itself may call, and a few things to print with. Written for a board without an operating system. */
#include "board.h"

void *memcpy(void *to, const void *from, size_t n) {
  char *a = to; const char *b = from;
  if ((((uintptr_t)a | (uintptr_t)b) & 3) == 0) for (; n >= 4; n -= 4, a += 4, b += 4) *(uint32_t *)a = *(const uint32_t *)b;
  while (n--) *a++ = *b++;
  return to;
}
void *memmove(void *to, const void *from, size_t n) {
  char *a = to; const char *b = from;
  if (a <= b) return memcpy(to, from, n);
  while (n--) a[n] = b[n];
  return to;
}
void *memset(void *to, int c, size_t n) {
  char *a = to;
  if (((uintptr_t)a & 3) == 0) { uint32_t w = (unsigned char)c * 0x01010101u; for (; n >= 4; n -= 4, a += 4) *(uint32_t *)a = w; }
  while (n--) *a++ = (char)c;
  return to;
}
int memcmp(const void *x, const void *y, size_t n) {
  const unsigned char *a = x, *b = y;
  for (; n--; a++, b++) if (*a != *b) return *a - *b;
  return 0;
}
size_t strlen(const char *s) { size_t n = 0; while (s[n]) n++; return n; }

void print_char(char c) { while (!(UART_STATUS & UART_READY)) {} UART_DATA = (unsigned char)c; }
void print(const char *s) { while (*s) print_char(*s++); }
void print_int(int v) {
  char b[12]; int i = 0; unsigned u = v < 0 ? -(unsigned)v : (unsigned)v;
  do b[i++] = (char)('0' + u % 10); while (u /= 10);
  if (v < 0) b[i++] = '-';
  while (i) print_char(b[--i]);
}
void wait(unsigned ticks) { unsigned from = TIME; while (TIME - from < ticks) {} }
