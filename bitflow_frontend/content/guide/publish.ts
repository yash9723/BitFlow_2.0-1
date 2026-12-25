import type { Chapter } from "@/lib/guide/types";

const COUNTER = `module my_counter(input clk, input rst, output reg [3:0] q);
  always @(posedge clk)
    if (rst) q <= 0;
    else     q <= q + 1;
endmodule
`;
const COUNTER_TB = `module tb;
  reg clk = 0, rst = 1;
  wire [3:0] q;
  my_counter dut(.clk(clk), .rst(rst), .q(q));
  always #5 clk = ~clk;
  initial begin
    #12 rst = 0;
    #50 $display(q === 5 ? "ALL TESTS PASSED" : "FAIL");
    $finish;
  end
endmodule
`;
const MANIFEST = `{
  "sources": ["rtl/my_counter.v"],
  "tests": [{ "name": "counts to five", "testbench": "tb/my_counter_tb.v" }]
}
`;

const chapter: Chapter = {
  slug: "publish",
  title: "Share your work with developers",
  about: "Publish a block that others can use in their designs, use theirs, and put a design that runs on your own web page.",
  tasks: [
    {
      id: "publish-a-block", title: "Publish a block in the IP library", page: "/ip", who: "learner", server: true, setup: true, words: "ip core library publish release version package license reuse module",
      why: "A block is a design other people can use inside their own. Our servers check it first, so the badges on it come from us and not from you.",
      steps: [
        { say: "Make the block.", file: ["rtl/my_counter.v", COUNTER] },
        { say: "Make a testbench for it. A block without a test that passes can't be published.", file: ["tb/my_counter_tb.v", COUNTER_TB] },
        { say: "List them in `bitflow.json`.", file: ["bitflow.json", MANIFEST] },
        { say: "Write a `README.md` that says what the block does and how to connect it. It's shown on the block's page.", file: ["README.md", "# my-counter\n\nCounts clock ticks from 0 to 15 and starts again. Hold `rst` high for one tick to go back to 0.\n"] },
        { say: "Publish it. Your token needs **Publish IP packages** ticked. Everyone can see the block, its code and its owner's public name.", run: 'bitflow publish --name my-counter --version 1.0.0 --license MIT --description "A four-bit counter"', prints: "Published my-counter@1.0.0: …/ip/my-counter" },
      ],
      trouble: [
        { q: "It wasn't published.", a: "One of the checks didn't pass, and the answer says which. Run `bitflow check` until they all do." },
        { q: "How do I change a block?", a: "Publish it again with a higher version, such as `1.0.1`. A published version never changes, so nobody's design breaks." },
        { q: "The name is taken.", a: "Names belong to whoever used them first. Choose another one, in small letters, numbers and dashes." },
      ],
    },
    {
      id: "add-a-block", title: "Use a block from the library in your project", page: "/ip", who: "learner", server: true, setup: true, words: "ip add download install dependency fifo synchroniser module instance",
      steps: [
        { say: "Find a block in the library, and look at its tests and its inputs and outputs. This one is called **pulse-sync**.", at: { role: "link", name: "pulse-sync" } },
        { say: "In your project's folder, add it by its name. Its files go in `ip/pulse-sync`.", run: "bitflow add pulse-sync", prints: "Added pulse-sync@1.0.0 (MIT):\n…pulse_sync.v\nAdd these paths to \"sources\" in your bitflow.json." },
        { say: "Add its files to `sources` in your `bitflow.json`, and use the module as you would your own." },
      ],
      trouble: [{ q: "I want the same version every time.", a: "Add the version: `bitflow add pulse-sync@1.0.0`." }],
    },
    {
      id: "embed", title: "Put a design that runs on your web page", page: "/profile", who: "learner", setup: true, words: "embed iframe blog course website widget player",
      why: "Readers of your blog or course can press Run and see the waveform, without an account and without leaving your page.",
      steps: [
        { say: "Share the design from the Sandbox first, and open its page. Your listed designs are also here on your profile, under **Work**.", at: { role: "link", name: "My counter" }, do: "click", see: { role: "button", name: "Embed" } },
        { say: "Press **Embed**. The code is copied, and shown in a box as well.", at: { role: "button", name: "Embed" }, do: "click", browser: { asks: "into your page or course site" }, shot: true },
        { say: "Paste it into your page. To change its height, change the number after `height`." },
      ],
      trouble: [
        { q: "There's no **Embed** button.", a: "Only designs in Verilog have one, because those run in the reader's own browser." },
        { q: "I changed the design, and the page still shows the old one.", a: "It shows what you shared last. Open the saved project in the Sandbox and share it again. The link stays the same, so your page changes by itself." },
      ],
    },
  ],
};
export default chapter;
