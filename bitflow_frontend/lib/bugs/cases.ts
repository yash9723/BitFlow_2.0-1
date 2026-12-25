/**
 * lib/bugs/cases.ts — the two famous bugs as people read them (/famous-bugs): the story, where each part of it comes from, and which steps go
 * with it (lib/heist/famous.ts has those). `seen` holds the words in the source that back a paragraph up. scripts/famous-bugs.check.ts --live
 * opens the sources that are plain web pages again and looks for them; the PDFs and NASA's own page have to be read by a person.
 */
export const READ = "2026-12-25";
export interface Source { name: string; url: string; /** Can't be read by a script: a PDF, or a page that needs a browser. */ byHand?: true }
export interface Told { text: string; from: Source; seen: string[] }
export interface Case { slug: string; title: string; short: string; line: string; lead: string; story: Told[]; real: string[]; steps: { id: string; name: string }[]; /** The step whose design the page shows and opens in the Sandbox. */ design: string }

const SHIRRIFF: Source = { name: "Ken Shirriff", url: "https://www.righto.com/2024/12/this-die-photo-of-pentium-shows.html" };
const LETTER: Source = { name: "Nicely's letter", url: "https://pvs-studio.com/en/blog/posts/0454/" };
const WIKI: Source = { name: "Wikipedia", url: "https://en.wikipedia.org/wiki/Pentium_FDIV_bug" };
const BOARD: Source = { name: "NASA's lessons learned", url: "https://llis.nasa.gov/lesson/637", byHand: true };
const REPORT: Source = { name: "the board's report", url: "https://spacese.spacegrant.org/Failure%20Reports/WIRE_Mishap_summary.pdf", byHand: true };
const KATZ: Source = { name: "Richard Katz, NASA Goddard", url: "https://ntrs.nasa.gov/api/citations/19990109155/downloads/19990109155.pdf", byHand: true };

export const CASES: Case[] = [
  {
    slug: "pentium-division", title: "The $475 million division", short: "Intel's Pentium, 1994",
    line: "A few empty cells in a table, and Intel's newest chip got some divisions wrong.",
    lead: "In 1994 Intel's newest chip got 4195835 ÷ 3145727 wrong. Here's a divider with the same mistake. Type two numbers, and watch what happens in step 9.",
    story: [
      { text: "The Pentium came out in 1993. To divide quickly, it worked out two bits of the answer in every step, where the 486 before it did one. It picked each pair by looking it up in a table.", from: SHIRRIFF, seen: ["In 1993, Intel released", "two bits of the quotient per step", "one clock cycle for each bit"] },
      { text: "Thomas Nicely, a mathematics professor in Virginia, first got wrong results in June 1994, while he was working on prime numbers. It took him until October to be sure that it wasn't his program, his compiler or the rest of the computer.", from: LETTER, seen: ["as long ago as June, 1994", "not until 19 October 1994", "Professor of Mathematics"] },
      { text: "Intel had already found it itself, and thought it hardly mattered: by its own figures, one random division in 9 billion goes wrong. At first it only replaced a chip if you could show that you needed the accuracy.", from: SHIRRIFF, seen: ["Intel's internal testing", "one in 9 billion", "couldn't get a fixed Pentium"] },
      { text: "After weeks of bad press it gave in, and offered a new chip to everyone who asked. In January it put the cost in its accounts: $475 million.", from: WIKI, seen: ["replace all flawed Pentium processors on request", "$475 million"] },
      { text: "The table's corners hold 0, because a remainder can't get there. But the edge of one corner was drawn one row too low, so some cells that a remainder can reach held 0 too. Intel said a script had lost five entries. In 2024 Ken Shirriff read the table from the chip itself, with a microscope, and found 16 missing, all along one line. Only five of them can ever be reached.", from: SHIRRIFF, seen: ["16 entries were omitted", "error in a script", "examining the PLA under a microscope", "11 of the missing entries have no effect"] },
    ],
    real: [
      "This divider gives the wrong answers that real Pentiums gave. We checked it against four that were printed at the time, and against all 23 numbers that Andreas Kaiser's Pentium got wrong in 1994, out of 25 billion he tried.",
      "It has 16 gaps, one in each column, like the chip under the microscope. And when we gave it 400,000 random divisions it got every one of them right, which is why the bug was so hard to find.",
      "It isn't Intel's circuit. The table follows the published analysis of the chip's mistakes, and everything around it is ours. The Verilog below is a narrower one, 28 bits wide, to keep it short.",
    ],
    steps: [{ id: "bug-pentium-find", name: "Find another one" }, { id: "bug-pentium-fix", name: "Mend the table" }, { id: "bug-pentium-check", name: "Write the missing check" }],
    design: "bug-pentium-fix",
  },
  {
    slug: "wire-telescope", title: "The telescope that lost its cover", short: "NASA's WIRE, 1999",
    line: "The reset was in the code. It was waiting for a clock that hadn't started yet.",
    lead: "In 1999 NASA switched on a box on its new space telescope, and the telescope was lost. The reset that should have stopped it was there, but it was waiting for a clock that hadn't started yet. Switch it on and see.",
    story: [
      { text: "WIRE was a small infrared telescope, sent up to look at distant galaxies. To see them it had to be very cold, so it carried solid hydrogen, and a cover that was to stay on until later.", from: BOARD, seen: ["deep infrared, extra galactic science survey", "solid hydrogen", "ejected earlier than planned"] },
      { text: "It was launched on 4 March 1999. On its first pass over Antarctica, engineers switched on the box that fires the small charges holding things shut. NASA's board found that the cover went at about that moment, before anyone had told it to.", from: REPORT, seen: ["launched on March 4, 1999", "McMurdo", "approximately the time the WIRE pyro electronics box was first powered on"] },
      { text: "Without the cover the hydrogen warmed up and streamed out, and spun the telescope up to 60 turns a minute. Four months' worth was gone within 36 hours. On 8 March the mission was given up.", from: REPORT, seen: ["sixty revolutions per minute", "Within 36 hours of launch", "4-month supply", "declared a loss on March 8, 1999"] },
      { text: "The board calls the cause a digital logic design error. The reset needed a clock tick, and nobody had allowed for the time a crystal takes to start. The FPGA wasn't sure to follow its own logic in those first moments either, and nothing on the board stood between its pins and the charges.", from: BOARD, seen: ["digital logic design error", "synchronous reset", "start-up time of the Vectron crystal clock oscillator", "not blocked from the pyrotechnic devices"] },
      { text: "The box had been tested. But the test equipment couldn't show what it did in its first milliseconds, and switched off and on again, the flip-flops kept waking up the same way. Only after hours without power did they sometimes wake up differently.", from: KATZ, seen: ["limited fidelity and detection capabilities", "consistently power-up in the same state", "extended period of time, hours"] },
    ],
    real: [
      "The crystal's start-up times are real. Richard Katz of NASA measured them on a spare from the flight, at 10 °C.",
      "Waking up at random is a model, and it's the one he uses: two flip-flops both have to be 1, so the cover goes one time in four. Real ones aren't random. They depend on the supply, the chip and how long it's been off, which is why testing missed this.",
      "The Verilog is ours, written to have the two mistakes that the board describes. It isn't the flight design. And a proof about this code covers this code: real pyro electronics need more than two right modules.",
    ],
    steps: [{ id: "bug-wire-reset", name: "Make it wake up safe" }, { id: "bug-wire-board", name: "Hold the pins down" }, { id: "bug-wire-check", name: "Write the missing check" }],
    design: "bug-wire-reset",
  },
];
export const caseOf = (slug: string) => CASES.find((c) => c.slug === slug);
/** Where a step is shown. */
export const homeOf = (step: string) => { const c = CASES.find((x) => x.steps.some((s) => s.id === step)); return c && `/famous-bugs/${c.slug}?step=${c.steps.findIndex((s) => s.id === step) + 1}`; };
