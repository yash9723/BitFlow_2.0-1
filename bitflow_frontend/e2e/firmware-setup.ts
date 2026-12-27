/**
 * e2e/firmware-setup.ts — run by e2e/firmware.spec.ts against the e2e database: a made-up learner, whose "accepted" CPU does one thing right (it steps from address to address) and the rest
 * wrong on purpose, so that no solution is kept here. Prints { token }. Usage: npx tsx e2e/firmware-setup.ts <stamp>
 */
import { prisma } from "@/lib/prisma";
import { CONSENT_VERSION } from "@/lib/privacy";

const WRONG = `module rv_cpu (input wire clk, input wire rst, output wire [31:0] imem_addr, input wire [31:0] imem_data, output wire [31:0] dmem_addr, output wire [31:0] dmem_wdata,
  output wire dmem_we, input wire [31:0] dmem_rdata, output wire wb_en, output wire [4:0] wb_rd, output wire [31:0] wb_data);
  reg [31:0] pc; always @(posedge clk) if (rst) pc <= 32'd0; else pc <= pc + 32'd4;      // every jump is missed
  assign imem_addr = pc; assign dmem_addr = imem_data; assign dmem_wdata = dmem_rdata; assign dmem_we = 1'b0; assign wb_en = 1'b0; assign wb_rd = 5'd0; assign wb_data = 32'd0;
endmodule`;

(async () => {
  const stamp = process.argv[2], token = `e2e-firmware-${stamp}-${Math.random().toString(36).slice(2)}`;
  const step = await prisma.question.findUniqueOrThrow({ where: { slug: "rv-cpu" }, select: { id: true } });
  const user = await prisma.user.create({ data: {
    username: `fw_${stamp}`, password: "none", birthYear: 1995, birthMonth: 1, consentVersion: CONSENT_VERSION, consentAt: new Date(),
    sessions: { create: { token, expiresAt: new Date(Date.now() + 3_600_000) } },
  } });
  await prisma.submission.create({ data: { userId: user.id, problemId: step.id, accepted: true, language: "verilog", designCode: WRONG, testbenchCode: "", simStatus: "passed" } });
  console.log(JSON.stringify({ token }));
  await prisma.$disconnect();
})().catch((err) => { console.error(err); process.exit(1); });
