pulse-sync: carries one-cycle pulses safely from one clock domain to another.

Each pulse on pulse_a (clk_a domain) flips a toggle; the toggle crosses into clk_b through a two-flip-flop
synchroniser (sync_2ff, usable on its own for any single slow-changing bit), and each change becomes a one-cycle
pulse on pulse_b. Leave at least three clk_b cycles between pulses, or two of them merge into one.
Resets are asynchronous and active low, one per domain.
