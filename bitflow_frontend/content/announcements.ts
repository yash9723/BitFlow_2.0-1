/**
 * content/announcements.ts — release posts, shown on /announcements. prisma/seed.ts copies them to
 * the database on deploy, so a post goes live with its feature.
 *
 * Every push of something students can see adds a post here. Say only what really shipped, in plain
 * words, and keep each id forever: it's how the seed finds the post again.
 */
import type { AnnouncementPost } from "../lib/announcements";

export const RELEASE_POSTS: (AnnouncementPost & { publishedAt: string })[] = [
  {
    id: "twenty-three-boards-to-run-it-on",
    kind: "feature",
    publishedAt: "2027-02-10T12:00:00Z",
    title: "Twenty-three boards, up close",
    body: `The Board Lab has fourteen new boards, and all of them now look like the real thing: bitflowvlsi.com/lab

- **From their makers' own design files:** Icepi Zero, UPduino, pico-ice, Cynthion, Olimex iCE40HX8K-EVB, Glasgow, ButterStick, the Tiny Tapeout board and the 2019 Supercon badge
- **Drawn by us:** iCEBreaker, iCEstick, Nexys A7, Arty A7 and DE10-Lite
- **Got one at home?** BitFlow now builds the file for five more real boards: UPduino, pico-ice, Icepi Zero, Cynthion and iCE40HX8K-EVB
- **Look closely:** every board has its own colour, its real chips with their names on, and copper you can see under the lacquer. Turn it round and zoom in
- **Pick one from the pictures** on the Board Lab page, or change boards while your design is running

One correction: on the Tang Nano 9K, BitFlow had the names of the two buttons the wrong way round. S1 is pin 4 and S2 is pin 3. On boards made before October 2022, the printing itself is the other way round.`,
  },
  {
    id: "three-more-analog-circuits",
    kind: "feature",
    publishedAt: "2026-12-28T04:44:00Z",
    title: "Three more circuits to shape",
    body: `bitflowvlsi.com/analog now has six circuits. The new ones:

- **Turn a voltage into a number:** the smallest converter there is, made of three inverters that tip over at different voltages. 40 XP
- **Which one is higher?** The comparator inside every memory and every converter: two voltages, 5 mV apart, and 210 ps to decide. 60 XP
- **A voltage that heat can't move:** one part falls when it gets warm, another rises. Find the sizes where they cancel out, from −40 to 125 °C. 75 XP

You can try them all without an account. Having an answer checked needs one.`,
  },
  {
    id: "see-the-chip-behind-the-report",
    kind: "feature",
    publishedAt: "2026-12-27T20:39:00Z",
    title: "See the chip behind the report",
    body: `Two pages have a new look, and more to see.

- **bitflowvlsi.com/scripts:** timing reports now come with the chip they're about. Choose a path, and light runs along its real wires, waiting in each cell as long as the report says. One press takes you to its lines in the report
- **bitflowvlsi.com/firmware:** the board is a photograph now, lit by its eight LEDs just as your program switches them. Under it, a logic analyser shows what each pin really did, down to 10 milliseconds`,
  },
  {
    id: "shape-your-own-transistors",
    kind: "feature",
    publishedAt: "2026-12-27T19:35:00Z",
    title: "Shape your own transistors",
    body: `There's a new page: bitflowvlsi.com/analog

Analog circuits aren't written, they're sized. Here you do it by hand: pull at a transistor on a real piece of silicon, it grows, and the curve beside it moves at once.

- **Three circuits:** copy a current exactly, make a clock out of five inverters, and build the amplifier that nearly every analog course starts with. 25 to 60 XP
- **Look inside:** cut any transistor open, and see the current pass under its gate
- **A real simulator:** ngspice runs in your browser, with SkyWater's own transistor models. Nothing to install, and no account needed to try

Each circuit has goals such as gain, speed and power. Checking your answer needs an account.`,
  },
  {
    id: "twelve-more-scripts",
    kind: "feature",
    publishedAt: "2026-12-27T18:20:00Z",
    title: "Twelve more scripts for chip engineers",
    body: `bitflowvlsi.com/scripts now has all 20 tasks. The new ones:

- **What did the wire say?** All you have is the waveform of a serial line. Find out which text went over it
- **Forty runs, how many bugs?** Sort a night of simulation logs into the bugs behind them, with a seed to repeat each one
- **Which tests could you drop?** Pick the few tests that try everything the others do
- **Draw the wafer.** Turn a tester's list into a map, and work out the yield
- **Eight on real chip reports:** the highest clock speed, the cell behind most slow paths, power, routing, the busiest wire, and where the tools add cells

Each script is tried on five sets of files that you haven't seen. They give 20 to 60 XP.`,
  },
  {
    id: "python-for-chip-engineers",
    kind: "feature",
    publishedAt: "2026-12-27T17:15:00Z",
    title: "Python for chip engineers, on real reports",
    body: `There's a new page: bitflowvlsi.com/scripts

Building one small chip leaves 700,000 lines of reports. Engineers don't read them, they write a script. Here you write those scripts, on the reports of chips we really built.

- **Eight tasks.** Find the worst path over nine corners, see where a path loses its time, find the cell that gets the least voltage, compare two versions of a chip, read a waveform, and more. Each gives 15 to 45 XP
- **Your script has to work, not just fit.** You see the files of one chip. When you press Check my answer, it's tried on five others
- **Python runs in your browser.** You don't have to install anything, and you can run and change scripts without an account

The chips were built with LibreLane on SkyWater's 130 nm process. The page says what they are, and shows one.`,
  },
  {
    id: "firmware-tasks",
    kind: "feature",
    publishedAt: "2026-12-27T13:52:00Z",
    title: "Sixteen more firmware tasks, up to your own scheduler",
    body: `bitflowvlsi.com/firmware now has 24 tasks in four parts. The new ones:

- **The serial line.** Send text byte by byte, answer what somebody types, follow orders, and check packets that may have been damaged
- **Interrupts.** Keep time while the program is busy, catch a press that lasts 2 milliseconds, queue up letters, and mend a program that reads two numbers at the wrong moment
- **A small system.** Run a pedestrian crossing, talk over three wires, and share one CPU between two programs. In the last task they don't even cooperate: your interrupt takes turns between them, as an operating system does

Together the 24 tasks give 905 XP. All of them work on the CPU you built yourself.`,
  },
  {
    id: "c-on-your-own-cpu",
    kind: "feature",
    publishedAt: "2026-12-27T13:12:00Z",
    title: "Write C for the CPU you built",
    body: `There's a new page: bitflowvlsi.com/firmware

It's a small computer with eight LEDs, six buttons and a serial line. Write C, press Compile and run, and watch the board do it. You can stop it and go on line by line.

- **Try it first.** Three programs are ready to run without an account
- **Eight tasks**, from lighting one LED to ignoring a button that bounces. Your program is judged by what the board does. Each gives 15 to 40 XP
- **Use your own CPU.** If you've finished the RISC-V steps, the same program runs on the gates you designed, and every answer is checked. If your CPU gets one wrong, the page says which

The compiler is GCC. That CPU can't load single bytes and has never heard of interrupts, and C needs both. The page explains the two old tricks that make it work.`,
  },
  {
    id: "your-own-fab",
    kind: "feature",
    publishedAt: "2026-12-27T11:33:00Z",
    title: "Your own fab: make a chip, then find out why some don't work",
    body: `There's a new page: bitflowvlsi.com/fab

- **Make it.** Take a piece of a real chip from a bare wafer to the finished thing, in 58 steps. Turn it, stop anywhere, go back, or cut it open somewhere else. You can save it as a video
- **Run wafers.** Dust falls on hundreds of chips. Choose how much, how big a chip is and how long you test it, and look at what a speck did to the wires
- **Which machine did it?** Eight cases with wafers, a log and a list of suspects, solved the way a yield engineer solves them. Each gives 30 XP if you're signed in

You can bring your own chip. Press See it being made under a finished layout in the Sandbox, or Make a wafer of it on the live chip page.

We compared our slices with KLayout, a professional layout tool, at 1,000 places in 17 chips, and found no difference. The page says what's simpler than in a real factory.

This also corrected our layout viewer: it drew the first contacts taller than they are.`,
  },
  {
    id: "catch-the-ai",
    kind: "feature",
    publishedAt: "2026-12-26T02:47:00Z",
    title: "Catch the AI: a wrong design every Monday",
    body: `There's a new page: bitflowvlsi.com/catch

We asked a small AI model for Verilog modules, 822 times. 116 answers passed a simple test, and at least 43 of those were still wrong. Every Monday there's a new one to catch.

- You see what the AI was asked for and what it wrote, word for word
- You set the inputs, and its design answers at once
- When an output isn't what was asked for, point at it. You have five tries
- Then you find out what went wrong, and in which line

Anyone can play. Finding this week's gives 40 XP if you're signed in.`,
  },
  {
    id: "famous-bugs",
    kind: "feature",
    publishedAt: "2026-12-25T19:07:00Z",
    title: "Two bugs that made history, and you can fix them",
    body: `There's a new page: bitflowvlsi.com/famous-bugs

- **The $475 million division.** In 1994 Intel's Pentium got some divisions wrong, because of a few empty cells in a table. Type two numbers and watch a remainder fall through one of them
- **The telescope that lost its cover.** In 1999 NASA switched on a box on its new space telescope, and the telescope was lost. The reset was there, but it was waiting for a clock that hadn't started yet. Switch it on yourself and count how often the cover goes

Each one has three steps. You mend the Verilog, and then you write the check that would have caught it. A solver looks for any way to make your answer go wrong. When it finds none, you've proved it.

Anyone can read the stories and break things. Having your answer checked needs an account, and the steps give XP. They don't count for the Silicon Heist board.`,
  },
  {
    id: "compare-verilog-sites",
    kind: "feature",
    publishedAt: "2026-12-25T15:27:00Z",
    title: "Which Verilog site is right for you?",
    body: `It might not be this one. There's a new page that puts HDLBits, Codiode, QuickSilicon, HDL2Chips, EDA Playground and BitFlow side by side: bitflowvlsi.com/compare

- It starts from what you need, and says which site to pick
- Every fact links to the page it came from
- It lists where the others are ahead of us

If you used ChipDev, which has shut down, there's a part for you too. And if we got something wrong, tell us and we'll fix it.`,
  },
  {
    id: "live-chip",
    kind: "feature",
    publishedAt: "2026-12-25T14:54:00Z",
    title: "Type Verilog, and watch it become a chip",
    body: `There's a new page: bitflowvlsi.com/live. You type Verilog on the left, and a chip lays itself out on the right and starts running. Change a line, and the cells find their new places a moment later.

- It uses the real cells of SkyWater's 130 nm process, and it all happens in your browser
- In the Sandbox, press Live chip above the testbench and it follows your own design, up to 1,000 cells
- You can copy a link to your chip, or save a video of it
- Anyone can try it for five minutes without an account

It's laid out by simplified rules, so you can see the idea at once. When you want the layout that's checked against the factory's rules, press ASIC and then Lay out in the Sandbox.

On the front page, your own line can become its own chip now, too.`,
  },
  {
    id: "wrong-answers-say-why",
    kind: "feature",
    publishedAt: "2026-12-25T11:45:00Z",
    title: "A wrong answer now says why",
    body: `Until today, most problems answered every wrong submission with "ERROR 0/1", whether you'd missed a semicolon or were nearly right. Sorry about that. The receipt now tells you what happened.

- If your code doesn't compile, you get the line to look at
- If a test failed, you see the first checks that did: exp is what the problem asks for, and got is what your design gave
- If a module or a port has the wrong name, it says which one

If a problem beat you before, it's worth another try.

The Sandbox also has a page of its own now, for people who don't have an account yet. Send it to someone who'd like it: bitflowvlsi.com/sandbox`,
  },
  {
    id: "change-one-line",
    kind: "feature",
    publishedAt: "2026-12-25T08:12:00Z",
    title: "Change one line, and the front page changes with it",
    body: `The front page is now painted by one line of Verilog, running as logic gates in your browser. Swap an operator or type your own line, and the picture changes at once.

- Scroll down to see the same line as a waveform, as gates, as a finished chip and on a board
- Press "Open it on the Bench" to keep going, with a screen and a knob for the speed
- Try (x & y) + t first

No account needed. If you're signed in, the front page takes you to your dashboard, so sign out or open a private window to see it.`,
  },
  {
    id: "one-broken-cell",
    kind: "feature",
    publishedAt: "2026-12-25T06:50:00Z",
    title: "Watch us find one broken cell",
    body: `There's a 46-second film at the top of "How the Living Chip works". A counter says 0 when it should say 8, and the film follows the wrong answer back to the one cell that caused it.

- Every cell in it is in its real place and lights when its output really changes
- Press "Break the same cell yourself" under the film to try it on the page

You'll find it at /chip/how. No account needed.`,
  },
  {
    id: "bitflow-3-apex",
    kind: "release",
    version: "3.0",
    pinned: true,
    publishedAt: "2026-10-31T12:00:00+05:30",
    title: "BitFlow 3.0 APEX is here",
    body: `The biggest update so far, built to take you from your first logic gate to interview-ready digital design.

- A new 20-chapter Academy with interactive animations, live circuits and practice questions
- A professional circuit Studio with graded challenges
- Interview prep with timed mock interviews
- 15 new Arena problems
- Board Lab checks on your real FPGA board, plus a waveform view
- Your Lab and Academy progress now saved to your account

Every update from here on is posted on this page, so watch the bell at the top of the site.`,
  },
  {
    id: "interview-prep",
    kind: "feature",
    publishedAt: "2026-10-31T11:00:00+05:30",
    title: "Interview prep and timed mock interviews",
    body: `Open Interview in the menu to practise by topic: state machines, arithmetic, timing and CDC, memories, protocols and verification, or start with the Top 25.

Ready to test yourself? A mock interview gives you one easy, one medium and one hard problem in 45 minutes. The AI tutor, hints and editorials stay closed until it ends, and you get a report with what you solved, when, your Submits and your gate count.

The Arena also has 15 new problems across Combinational, Sequential and Protocol, including a UART transmitter, an APB slave and a pulse crossing clock domains.`,
  },
  {
    id: "board-lab-check-on-board",
    kind: "feature",
    publishedAt: "2026-10-31T10:00:00+05:30",
    title: "Check your design on a real board",
    body: `Serial lessons in the Board Lab now have Check on my board. After you flash a lesson, BitFlow talks to your board over USB, sends the lesson's test text and checks the reply. A pass shows as Verified on hardware. It needs Chrome or Edge.

This check is brand new, so if your board behaves differently, please tell us through the Contact page.

Every Lab lesson also has a Waveform tab: record your design's ports as it runs, look at them in the viewer, or download a VCD file.`,
  },
  {
    id: "academy-20-chapters",
    kind: "feature",
    publishedAt: "2026-10-31T09:00:00+05:30",
    title: "A new Digital Electronics Academy, 20 chapters",
    body: `The Academy has been rewritten from the ground up, starting at "what is digital?" and going through number systems, Karnaugh maps, adders, flip-flops, state machines, timing, memories, ADC and DAC, and on to Verilog.

Chapters now have step-through animations, live circuits you can play with, K-maps, timing diagrams and practice questions.`,
  },
  {
    id: "studio-professional",
    kind: "feature",
    publishedAt: "2026-10-30T18:00:00+05:30",
    title: "A far more capable circuit Studio",
    body: `- Turn a K-map into a circuit and a circuit back into a K-map
- 13 new circuit parts, rotate and flip, auto-routing, tunnels and IEC symbols
- A timing panel, and FSM tools that minimise states and use Gray encoding
- Save circuits to your account and share them by link
- Graded circuit challenges
- VCD files you can download`,
  },
  {
    id: "progress-and-navigation",
    kind: "improvement",
    publishedAt: "2026-10-30T12:00:00+05:30",
    title: "Your progress follows you, and the site is easier to get around",
    body: `Board Lab and Academy progress is now saved to your account, so it follows you between devices.

The site also has one menu on every page, and a new Problems page lists everything in one place, with search and filters.`,
  },
  {
    id: "the-bench",
    kind: "feature",
    publishedAt: "2026-12-23T09:57:00Z",
    title: "The Bench: a screen, a speaker and a robot for your Verilog",
    body: `The Board Lab has a new bench. Open Board Lab, then The Bench, put parts on the table, wire them to your own ports and press run. Your circuit draws every pixel on the screen, plays every note and turns the robot's wheels.

- Nine parts to wire up: screen, speaker, buzzer, servo, shift register, keypad, knob, LED matrix and robot
- Clear messages when a wire can't work, and a logic analyser to clip on when something looks odd
- Save your bench, or share a link that runs for anyone who opens it
- Six new lessons: first pixel, bouncing ball, Pong, play a tune, drive the robot and follow the line

Everything in the Board Lab also has a new 3D look. And a fix: a register written as \`reg [7:0] a = 40\` now really starts at 40 on the virtual boards, as it does on a real FPGA.`,
  },
  {
    id: "open-the-chip",
    kind: "feature",
    publishedAt: "2026-12-23T15:27:00Z",
    title: "Open the chip and watch your design run inside",
    body: `Run any Board Lab lesson or bench, press Open the chip, and the lid lifts off. Inside is your own Verilog, placed and wired on the layout of a real FPGA, the iCE40, and still running. Cells light up as their values change.

- Pick a cell or a wire to see its value, what it works out, and the line of your code it came from
- See the slowest path: the reason your clock can't go any faster
- Zoom from the whole chip down to a single cell, or go full screen

The placing and wiring is done in your browser by nextpnr, a tool used for real boards. The first time, it downloads about 10 MB.`,
  },
  {
    id: "gate-sumo",
    kind: "feature",
    publishedAt: "2026-12-23T16:43:00Z",
    title: "Gate Sumo: your Verilog, a robot and a ring",
    body: `Two robots, one ring, and your circuit at the controls. Your robot feels the white edge, sees the other one and drives two wheels. Ten lines of Verilog are enough for a first win.

- Practise against seven of BitFlow's own robots, right in your browser, without an account
- Watch every bout in 3D, slow it down to a quarter speed, and see what each robot saw and did underneath
- Enter it in Feather, Middle or Open. A robot weighs its logic gates, plus 6 for every flip-flop
- Nobody else ever sees your code

Our strongest robot has only 79 gates and no memory at all. Can you beat it?`,
  },
  {
    id: "wave-of-the-day",
    kind: "feature",
    publishedAt: "2026-12-23T17:57:00Z",
    title: "Wave of the Day: one waveform, one line of Verilog",
    body: `You see the inputs and the start of an output. Which circuit made it? Write it as one line of Verilog, in six tries and with as few gates as you can.

- A new wave every day at midnight UTC, easy on Mondays and hard on Sundays. From Thursday, the output can remember
- A try runs like a testbench, until its first wrong cycle, and then shows you what the output really was
- Every wave has a par, the fewest gates we know of, and gates count the same for everyone
- Share your squares without giving the answer away

It takes about two minutes and needs no account. Signed in, solving the day's wave earns 20 XP.`,
  },
  {
    id: "chip-reveal",
    kind: "feature",
    publishedAt: "2026-12-24T03:57:00Z",
    title: "Real chip layouts are back, and your chip gets its own film",
    body: `Open ASIC in the Sandbox and lay out your design on SkyWater 130 nm again: every cell placed, every wire drawn, and checked against the factory's rules. A small design takes about a minute and a half.

- New: make a video of your finished chip. Your code, the cells it became, where each one landed, and the metal going down layer by layer. It's made in your browser and saved to your computer
- There is one layout machine, so it takes turns. If someone else is on it, yours starts by itself
- A layout is kept while the page is open, so download what you want to keep
- 10 layouts a day each, and 150 a month for everyone together

The after-layout leaderboards work again too.`,
  },
  {
    id: "living-chip",
    kind: "feature",
    publishedAt: "2026-12-24T07:18:00Z",
    title: "The Living Chip: one chip, and everyone gets a tile",
    body: `There's a new chip on BitFlow, and it's running. Every tile on it is somebody's Verilog, placed and wired for real on SkyWater 130 nm. The cells you see lighting up are the ones in the finished layout, simulated in your browser as you watch.

- Zoom from the whole chip down to a single logic cell. Click one to see what it does, its value and what it's wired to
- Set a tile's inputs yourself, or step it one clock cycle at a time
- Twelve of our own designs are there to start: a tiny processor, a prime finder, Rule 110, a serial port that says hello
- Add yours: a clock, a reset, 8 inputs, 8 outputs and up to 800 gates. Laying it out takes two to five minutes

Looking around needs no account.`,
  },
  {
    id: "open-door",
    kind: "feature",
    publishedAt: "2026-12-24T09:14:00Z",
    title: "Show a friend: the new home page runs a real chip",
    body: `bitflowvlsi.com now opens with a finished chip layout running beside the Verilog it came from. Press its inputs, pause it, or step it one clock cycle at a time.

- Below it, two robots fight in Gate Sumo, Snake plays itself on a CPU, and today's wave is waiting
- Everything a visitor is offered opens without an account, so a link is all a friend needs
- Gate Sumo now runs smoothly on computers without a graphics card, with the ring seen from above

You're signed in, so you go straight to your dashboard. To see it yourself, open the site in a private window.`,
  },
  {
    id: "share-pictures",
    kind: "feature",
    publishedAt: "2026-12-24T09:52:00Z",
    title: "Post a link, and it shows your actual chip",
    body: `Links to BitFlow now come with a picture of the thing itself, drawn when someone opens them.

- Your tile on the Living Chip shows your real layout, with the cells that just switched lit up. The share buttons are beside it when you pick your tile
- A Gate Sumo match shows the path each robot took, without giving away who wins
- A Core League race shows both times side by side, and a wave shows the day's puzzle

If you're under 18, a picture shows "Student" with a short code, just like the page does.`,
  },
  {
    id: "guide-developers",
    kind: "feature",
    publishedAt: "2026-12-25T05:10:00Z",
    title: "BitFlow in your terminal, your editor and on GitHub",
    body: `The user guide has a new part for developers. You can solve problems, simulate your own files and check a whole project from your terminal or your editor.

- Install the bitflow command once. A submit from your terminal counts like one here: XP, streak and league
- Extensions for VS Code, JetBrains and Neovim, and one for your browser that opens Verilog files from GitHub in the Sandbox. You can download all four now
- Have every push to GitHub tested, linted and measured, with a comment on each pull request that shows what the change did to size and speed

The whole guide is also a PDF now, so you can read it offline. You'll find both at /guide.`,
  },
  {
    id: "guide-every-part",
    kind: "feature",
    publishedAt: "2026-12-25T03:40:00Z",
    title: "The user guide now covers all of BitFlow",
    body: `Ten new chapters. Whatever you want to do here, there should now be a page that shows you how, and a tour that points at the real buttons.

- Problems and contests, the Academy, the Board Lab, every Studio tool, your own CPU, the games, mock interviews, leagues, your profile and your privacy settings
- What counts as a strike in a mock interview, before you start one
- A page to look things up: every limit, the keyboard shortcuts, and what the simulator's error messages mean in plain words

We also fixed two things. Hints on practice problems used to stay locked until you reloaded the page. Now they open when you press them. And when someone sends you a link to their Studio drawing, the button to open it now shows up where you can see it.

Press ? at the top of any page, or open the guide from the menu.`,
  },
  {
    id: "user-guide",
    kind: "feature",
    publishedAt: "2026-12-24T18:45:00Z",
    title: "A user guide that points at the real buttons",
    body: `There's now a guide to using BitFlow. It starts with your first half hour here and the whole Sandbox, and more chapters are on the way.

- Read any task step by step, with pictures, or press "Show me on the page" and it points at the real buttons while you do it
- Press ? at the top of a page to see what the guide has about it
- Ctrl+K finds tasks too: try "share a design"

Our tests follow the same steps before every release, so when a button moves, we know which page of the guide to fix.

Practice problems are easier to read as well: tables, code and bold text are drawn properly now, where you used to see the raw marks. You'll find the guide at /guide, and in the menu.`,
  },
  {
    id: "how-the-chip-works",
    kind: "feature",
    publishedAt: "2026-12-24T16:44:00Z",
    title: "Break a cell on the chip, and see if we notice",
    body: `There's a new page that shows how the Living Chip works. It follows one small counter from nine lines of Verilog to the cells running in your browser.

- See which cells are logic, which are registers, and how the clock reaches all of them
- Click any cell to break it. The page tells you which clock cycle gave it away
- We broke the cells of 13 tiles one at a time, all but the 73 that carry the clock: 4,058 broken chips. The check that guards the chip now notices 98.9% of them

It's at the top of the Living Chip page, under "How it works". No account needed.`,
  },
];
