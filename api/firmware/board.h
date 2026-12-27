/* The board's devices. Each is a word at a fixed address: reading or writing it talks to the hardware. */
#ifndef BOARD_H
#define BOARD_H
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#define REG(n)        (*(volatile uint32_t *)(0x80000000u + 4u * (n)))
#define LEDS          REG(0)   /* bit 0 to 7: one LED each */
#define BUTTONS       REG(1)   /* bit 0 to 5: 1 while a button is held */
#define UART_DATA     REG(2)   /* write a byte to send it; read the byte that came in */
#define UART_STATUS   REG(3)
#define TIME          REG(4)   /* clock ticks since the start */
#define TIMER_PERIOD  REG(5)   /* the timer asks for an interrupt every so many ticks; 0 stops it */
#define IRQ_ENABLE    REG(6)   /* which devices may interrupt */
#define IRQ_PENDING   REG(7)   /* which are asking; write a 1 to clear it */

#define UART_READY    1        /* in UART_STATUS: you can send the next byte */
#define UART_CAME     2        /* a byte has come in; write this bit back once you've read it */

#define IRQ_TIMER     1
#define IRQ_RX        2
#define IRQ_TX        4
#define IRQ_BUTTON    8

#define TICKS_PER_SECOND 50000u

/* Called for every interrupt, if you write it. */
void interrupt(void);

void print(const char *text);
void print_char(char c);
void print_int(int value);
void wait(unsigned ticks);
void *memcpy(void *to, const void *from, size_t n);
void *memmove(void *to, const void *from, size_t n);
void *memset(void *to, int c, size_t n);
int memcmp(const void *a, const void *b, size_t n);
size_t strlen(const char *s);
#endif
