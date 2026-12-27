MEMORY { CODE (rx) : ORIGIN = 0, LENGTH = 16K  ROM (r) : ORIGIN = 0x10000000, LENGTH = 16K  RAM (rw) : ORIGIN = 0x30000000, LENGTH = 8K }
ENTRY(_start)
LEDS = 0x80000000; BUTTONS = 0x80000004; UART_DATA = 0x80000008; UART_STATUS = 0x8000000c; TIME = 0x80000010; TIMER_PERIOD = 0x80000014; IRQ_ENABLE = 0x80000018; IRQ_PENDING = 0x8000001c;
SECTIONS {
  .text : { KEEP(*(.init)) *(.text .text.*) . = ALIGN(4); } > CODE
  .rodata : { *(.rodata .rodata.* .srodata .srodata.*) . = ALIGN(4); } > ROM
  .data : { __data = .; *(.data .data.* .sdata .sdata.*) . = ALIGN(4); __data_end = .; } > RAM AT > ROM
  __data_rom = LOADADDR(.data);
  .bss (NOLOAD) : { *(.bss .bss.* .sbss .sbss.* COMMON) . = ALIGN(4); __bss_end = .; } > RAM
  __stack = ORIGIN(RAM) + LENGTH(RAM);
  /DISCARD/ : { *(.comment) *(.riscv.attributes) *(.note*) *(.eh_frame*) }
}
