sync-fifo: a synchronous FIFO with full, empty and a count.

Parameters: WIDTH (bits per entry, default 8), DEPTH_LOG2 (2**DEPTH_LOG2 entries, default 4 = 16).
Reads are first-word fall-through: rd_data shows the oldest entry whenever empty is low, and rd_en removes it.
A write when full and a read when empty are ignored, so the FIFO can't overflow or underflow.
Reset is synchronous and active high.
