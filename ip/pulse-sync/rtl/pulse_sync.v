// sync_2ff: the classic two-flip-flop synchroniser for one bit entering the clk domain.
module sync_2ff (
  input  wire clk,
  input  wire rst_n,
  input  wire d,
  output wire q
);
  reg s1, s2;
  always @(posedge clk or negedge rst_n)
    if (!rst_n) begin s1 <= 1'b0; s2 <= 1'b0; end
    else        begin s1 <= d;    s2 <= s1;   end
  assign q = s2;
endmodule

// pulse_sync: carries one-cycle pulses from clk_a to clk_b. Each pulse flips a toggle in clk_a's domain; the toggle
// crosses through sync_2ff, and a change seen in clk_b's domain becomes one clk_b-cycle pulse. Pulses must be at
// least three clk_b cycles apart, or two of them merge.
module pulse_sync (
  input  wire clk_a,
  input  wire rst_a_n,
  input  wire pulse_a,
  input  wire clk_b,
  input  wire rst_b_n,
  output wire pulse_b
);
  reg toggle_a;
  always @(posedge clk_a or negedge rst_a_n)
    if (!rst_a_n)     toggle_a <= 1'b0;
    else if (pulse_a) toggle_a <= ~toggle_a;

  wire toggle_b;
  sync_2ff u_sync (.clk(clk_b), .rst_n(rst_b_n), .d(toggle_a), .q(toggle_b));

  reg toggle_b_d;
  always @(posedge clk_b or negedge rst_b_n)
    if (!rst_b_n) toggle_b_d <= 1'b0;
    else          toggle_b_d <= toggle_b;

  assign pulse_b = toggle_b ^ toggle_b_d;
endmodule
