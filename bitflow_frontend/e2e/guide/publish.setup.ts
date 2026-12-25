/**
 * e2e/guide/publish.setup.ts — run by e2e/guide.spec.ts against the e2e database, before a "Share your work with developers" task that
 * says setup: true. Usage: npx tsx e2e/guide/publish.setup.ts <taskId> <username>.
 */
import { prisma } from "@/lib/prisma";
import { libraryBlock } from "./block";

const SETUPS: Record<string, (userId: string) => Promise<unknown>> = {
  /** The name the task uses is free, however often it has run before. */
  "publish-a-block": () => prisma.ipPackage.deleteMany({ where: { name: "my-counter" } }),
  "add-a-block": libraryBlock,
  "embed": (userId) => prisma.sharedDesign.create({ data: {
    id: `e${userId.replace(/\W/g, "").slice(-11)}`, ownerId: userId, title: "My counter", public: true, designCode: "module counter (input wire clk, output reg [3:0] q);\n  initial q = 0;\n  always @(posedge clk) q <= q + 4'd1;\nendmodule\n",
    testbenchCode: "module tb;\n  reg clk = 0;\n  wire [3:0] q;\n  counter dut (clk, q);\n  always #5 clk = ~clk;\n  initial begin\n    $dumpvars;\n    #100 $display(\"q is %0d\", q);\n    $finish;\n  end\nendmodule\n",
  } }),
};

(async () => {
  if (!(process.env.DATABASE_URL ?? "").startsWith("file:")) throw new Error("Only for a local test database.");
  const [taskId, username] = process.argv.slice(2); if (!SETUPS[taskId]) throw new Error(`Nothing to set up for ${taskId}.`);
  await SETUPS[taskId]((await prisma.user.findUniqueOrThrow({ where: { username }, select: { id: true } })).id);
  await prisma.$disconnect();
})().catch((err) => { console.error(err); process.exit(1); });
