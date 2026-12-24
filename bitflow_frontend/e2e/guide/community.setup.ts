/**
 * e2e/guide/community.setup.ts — run by e2e/guide.spec.ts against the e2e database, before a "Profile and community" task that says setup: true.
 * Usage: npx tsx e2e/guide/community.setup.ts <taskId> <username>. Makes three made-up people with small projects, a class and a library block,
 * or puts them back as they were: only its own rows, so it can run many times and beside other tests.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@/lib/prisma";
import { CONSENT_VERSION } from "@/lib/privacy";

const CLASS_CODE = "GDE2K7M", BUZZER = "guideBuzz1", LAMP = "guideLamp1", days = (n: number) => new Date(Date.now() + n * 86_400_000);
const person = (username: string, more: object = {}) => {
  const data = { password: "none", birthYear: 1990, birthMonth: 1, consentVersion: CONSENT_VERSION, consentAt: new Date(), publicProfile: true, ...more };
  return prisma.user.upsert({ where: { username }, create: { username, ...data }, update: data });
};
const design = (id: string, ownerId: string, d: { title: string; slug: string | null; description: string | null; topics: string[]; forks: number; designCode: string; testbenchCode: string; readme: string }) => {
  const { readme, topics, ...rest } = d, data = { ...rest, topics: JSON.stringify(topics), files: JSON.stringify([{ name: "README.md", content: readme }]), public: true, publishedAt: d.slug ? days(-2) : null };
  return prisma.sharedDesign.upsert({ where: { id }, create: { id, ownerId, ...data }, update: data });
};

/** Mira has two people following her and the project to open first. */
async function people() {
  const mira = await person("mira_codes", { bio: "I build small things that blink and beep. Learning about FIFOs." }), sam = await person("sam_builds", { bio: "First-year student. FPGA boards at the weekend." }), noor = await person("noor_rtl", { bio: "Verilog, tests and tea." });
  await prisma.follow.deleteMany({ where: { followeeId: mira.id } });
  await prisma.follow.createMany({ data: [sam, noor].map((p) => ({ followerId: p.id, followeeId: mira.id })) });
  await design(BUZZER, mira.id, {
    title: "Quiz buzzer", slug: "quiz-buzzer", description: "The first of four buttons wins, and a counter shows how many rounds you've played.", topics: ["game", "buttons"], forks: 40,
    designCode: "module quiz_buzzer (\n  input  wire       clk, reset,\n  input  wire [3:0] button,\n  output reg  [3:0] winner,   // one light for each player\n  output reg  [7:0] rounds\n);\n  initial rounds = 0;\n  // Nobody has won yet: take the first press. Two at once: the lower number wins.\n  always @(posedge clk)\n    if (reset) winner <= 4'b0000;\n    else if (winner == 4'b0000 && button != 4'b0000) begin\n      winner <= button & (~button + 4'd1);\n      rounds <= rounds + 8'd1;\n    end\nendmodule\n",
    testbenchCode: "module tb;\n  reg clk = 0, reset = 1;\n  reg [3:0] button = 0;\n  wire [3:0] winner;\n  wire [7:0] rounds;\n  quiz_buzzer dut (clk, reset, button, winner, rounds);\n  always #5 clk = ~clk;\n  initial begin\n    #12 reset = 0; button = 4'b0100;\n    #10 button = 4'b0001;\n    #10 $display(winner == 4'b0100 && rounds == 1 ? \"PASS\" : \"FAIL\");\n    $finish;\n  end\nendmodule\n",
    readme: "# Quiz buzzer\n\nFour players, four buttons. The light of whoever presses **first** comes on and stays on.\n\n## How to use it\n- `button`: one bit for each player\n- `winner`: one light for each player\n- `reset`: starts the next round",
  });
  await design(LAMP, sam.id, {
    title: "Night light", slug: "night-light", description: "A lamp that comes on in the dark, with a counter so that a passing shadow doesn't count.", topics: ["fpga", "sensor"], forks: 12,
    designCode: "module night_light (input wire clk, dark, output wire lamp);\n  reg [3:0] seen = 0;\n  always @(posedge clk) seen <= !dark ? 4'd0 : lamp ? seen : seen + 4'd1;\n  assign lamp = (seen == 4'd15);\nendmodule\n",
    testbenchCode: "module tb;\n  reg clk = 0, dark = 0;\n  wire lamp;\n  night_light dut (clk, dark, lamp);\n  always #5 clk = ~clk;\n  initial begin\n    #20 dark = 1; #200 $display(lamp ? \"PASS\" : \"FAIL\");\n    $finish;\n  end\nendmodule\n",
    readme: "# Night light\n\nThe lamp comes on after 15 dark clock cycles in a row.",
  });
  return { mira, sam, noor };
}

const SETUPS: Record<string, (me: { id: string; username: string }) => Promise<unknown>> = {
  "find-a-project": people,
  "follow-people": people,
  "star-and-comment": async () => {
    const { sam, noor } = await people();
    await prisma.star.deleteMany({ where: { kind: "repo", ref: BUZZER } }); await prisma.repoComment.deleteMany({ where: { shareId: BUZZER } });
    await prisma.star.createMany({ data: [sam, noor].map((p) => ({ userId: p.id, kind: "repo", ref: BUZZER })) }); await prisma.sharedDesign.update({ where: { id: BUZZER }, data: { stars: 2 } });
    await prisma.repoComment.create({ data: { shareId: BUZZER, userId: sam.id, body: "Works on my board. Thank you for the README." } });
  },
  "feed-and-notifications": async (me) => {
    const { mira, sam, noor } = await people();
    await prisma.activity.deleteMany({ where: { actorId: { in: [mira.id, sam.id] } } });
    await prisma.activity.createMany({ data: [
      { actorId: mira.id, kind: "repo", ref: BUZZER, title: "mira_codes/quiz-buzzer", href: "/u/mira_codes/quiz-buzzer", createdAt: days(-1) },
      { actorId: sam.id, kind: "repo-update", ref: LAMP, title: "sam_builds/night-light", href: "/u/sam_builds/night-light", createdAt: days(-2) },
    ] });
    for (const p of [mira, sam]) await prisma.follow.upsert({ where: { followerId_followeeId: { followerId: me.id, followeeId: p.id } }, create: { followerId: me.id, followeeId: p.id }, update: {} });
    const mine = { title: `${me.username}/my-counter`, href: `/u/${me.username}/my-counter` };
    await prisma.notification.createMany({ data: [
      { userId: me.id, kind: "follow", actorId: noor.id, createdAt: days(-0.1) }, { userId: me.id, kind: "star", actorId: mira.id, ...mine, createdAt: days(-1) }, { userId: me.id, kind: "comment", actorId: sam.id, ...mine, createdAt: days(-2) },
    ] });
  },
  /** Shared and listed already, as the task's first step asks. */
  "publish-a-project": async (me) => {
    await prisma.user.update({ where: { id: me.id }, data: { publicProfile: true } });
    await design(`g${me.id.replace(/\W/g, "").slice(0, 12)}`, me.id, {
      title: "My counter", slug: null, description: null, topics: [], forks: 0, testbenchCode: "module tb;\nendmodule\n", readme: "# My counter\n\nCounts up, and shows the top bit on a light so that you can see it blink.",
      designCode: "module blinker (input wire clk, output wire led);\n  reg [23:0] n = 0;\n  always @(posedge clk) n <= n + 24'd1;\n  assign led = n[23];\nendmodule\n",
    });
  },
  "use-a-block": async (me) => {
    await prisma.project.create({ data: { ownerId: me.id, name: "My counter", designCode: "module top (input wire clk);\nendmodule\n", testbenchCode: "module tb;\nendmodule\n" } });
    if (await prisma.ipPackage.findUnique({ where: { name: "pulse-sync" }, select: { id: true } })) return;
    // The block in ../ip, as POST /api/ip stores it. The badges are the ones its real checks gave.
    const { mira } = await people(), dir = join(__dirname, "../../../ip/pulse-sync"), read = (f: string) => readFileSync(join(dir, f), "utf8"), port = (dir: string, name: string) => ({ dir, name, signed: false, range: null, width: 1 });
    const manifest = JSON.stringify({ sources: ["rtl/pulse_sync.v"], tests: [{ name: "eight pulses across clocks", testbench: "tb/pulse_sync_tb.v", language: "verilog" }], checks: { lint: true, cdc: true, synth: true, sta: null, equivalence: null } });
    await prisma.checkRun.upsert({ where: { id: "guideCheck01" }, create: { id: "guideCheck01", userId: mira.id, manifest, inputsSha: "guide", status: "pass", finishedAt: new Date() }, update: {} });
    await prisma.ipPackage.create({ data: { name: "pulse-sync", ownerId: mira.id, license: "MIT", description: "Carries one-cycle pulses safely from one clock domain to another.", versions: { create: {
      version: "1.0.0", manifest, files: JSON.stringify({ "rtl/pulse_sync.v": read("rtl/pulse_sync.v"), "tb/pulse_sync_tb.v": read("tb/pulse_sync_tb.v") }), sha256: "guide", readme: read("README.md"), checkRunId: "guideCheck01",
      top: JSON.stringify({ name: "pulse_sync", params: [], ports: [...["clk_a", "rst_a_n", "pulse_a", "clk_b", "rst_b_n"].map((n) => port("input", n)), port("output", "pulse_b")], clock: "clk_a", reset: { name: "rst_a_n", activeLow: true } }),
      badges: JSON.stringify([["tests", "Tests", "1/1 passing"], ["lint", "Lint", "clean"], ["cdc", "CDC", "2 clocks, safe"], ["gates", "Gates", "3"]].map(([id, label, value]) => ({ id, label, value, ok: true }))),
    } } } }).catch(async (err) => { if (!(await prisma.ipPackage.findUnique({ where: { name: "pulse-sync" }, select: { id: true } }))) throw err; });      // another worker was first
  },
  "join-a-class": async () => {
    const rao = await person("ms_rao", { publicProfile: false }), slugs = (await prisma.question.findMany({ where: { archived: false, title: { in: ["The First Wire", "Inverter (NOT Gate)", "AND Gate"] } }, select: { slug: true } })).map((q) => q.slug);
    const room = await prisma.classroom.upsert({ where: { joinCode: CLASS_CODE }, create: { name: "Digital Design, Monday lab", joinCode: CLASS_CODE, ownerId: rao.id, members: { create: { userId: rao.id, role: "TEACHER" } } }, update: {} });
    const week = { title: "Week 1: first gates", dueAt: days(6), problemSlugs: JSON.stringify(slugs) };
    await prisma.assignment.upsert({ where: { id: "guide-week-1" }, create: { id: "guide-week-1", classId: room.id, ...week }, update: week });
  },
};

(async () => {
  if (!(process.env.DATABASE_URL ?? "").startsWith("file:")) throw new Error("Only for a local test database.");
  const [taskId, username] = process.argv.slice(2); if (!SETUPS[taskId]) throw new Error(`Nothing to set up for ${taskId}.`);
  await SETUPS[taskId](await prisma.user.findUniqueOrThrow({ where: { username }, select: { id: true, username: true } }));
  await prisma.$disconnect();
})().catch((err) => { console.error(err); process.exit(1); });
