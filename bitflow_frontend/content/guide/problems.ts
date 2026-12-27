import type { Chapter } from "@/lib/guide/types";

const chapter: Chapter = {
  slug: "problems",
  title: "Problems, Arena and contests",
  about: "Pick a problem, get it marked, race other people, and write scripts for real chip reports.",
  tasks: [
    {
      id: "find-a-problem", title: "Find a problem that fits you", page: "/problems", who: "learner", words: "filter level difficulty topic tag search save star bookmark solved list easy hard",
      steps: [
        { say: "The list on the left picks a level. Press **Beginner**.", at: { role: "button", name: "Beginner" }, do: "click", see: { role: "button", name: "Clear", exact: true }, shot: true },
        { say: "Pick a topic with **Tag**. You can also press one of the small tags under a problem.", at: { role: "combobox", name: "Tag" }, do: { choose: "gates" }, shot: "after", wide: 1200 },
        { say: "Press the star at the end of a row to keep a problem for later.", at: { role: "button", name: "Save AND Gate" }, do: "click", see: { role: "button", name: "Remove AND Gate from saved" }, shot: "after", wide: 1200 },
        { say: "**Not solved yet** hides the ones you've done.", at: { role: "button", name: "Not solved yet" }, do: "click" },
        { say: "**Saved** shows only the ones with a star.", at: { role: "button", name: "Saved" }, do: "click", shot: "after" },
        { say: "Press **Clear** to see every problem again.", at: { role: "button", name: "Clear", exact: true }, do: "click" },
      ],
      trouble: [
        { q: "A problem has a padlock.", a: "It opens after you solve another one. The name of that one is under it." },
        { q: "My saved problems aren't on my other computer.", a: "Stars stay in the browser where you pressed them. What you've solved is kept in your account." },
      ],
    },
    {
      id: "get-unstuck", title: "Get a hint when you're stuck", page: "/problems/edge-detector", who: "learner", words: "hints help tutor ai stuck clue report wrong problem",
      steps: [
        { say: "On the left, scroll to the end of the problem. Most problems have one to three **Hints** there, and the later ones say more.", at: { role: "heading", name: "Hints" }, shot: true },
        { say: "Press the first one. Hints are free, so they don't cost XP.", at: { role: "button", name: "Hint 1" }, do: "click", see: { text: "Hint 1", exact: true } },
        { say: "Still stuck? Press **Tutor** at the top.", at: { role: "button", name: "Tutor" }, do: "click", see: { role: "button", name: "Give me a hint" }, shot: "after" },
        { say: "The tutor is an AI that can see the problem and your code. Press **Give me a hint**, or type your own question. It helps you find the next step, but it's told not to write the answer.", at: { role: "button", name: "Give me a hint" } },
      ],
      trouble: [{ q: "I think the problem itself is wrong.", a: "Press **Report an issue** beside its name at the top, and say what you saw." }],
    },
    {
      id: "failed-submit", title: "Find out why a Submit failed", page: "/problems/4-bit-counter", who: "learner", server: true, words: "wrong answer error verdict receipt failing test case debug waveform hidden",
      why: "You can't read the hidden tests, but you can see what your design did in the one that failed.",
      steps: [
        { say: "This problem starts with an empty design, so it's a safe one to get wrong. Press **Submit**.", at: { role: "button", name: "Submit" }, do: "click", see: { role: "button", name: "Explain my failure" } },
        { say: "You get a receipt. **ACCEPTED** is the only verdict that means it's right. **WRONG ANSWER** means that a test failed, and under it are the first checks that did: `exp` is what the problem asks for, and `got` is what your design gave. You don't lose XP.", at: { text: "VERDICT" }, shot: true, wide: 430 },
        { say: "Under the receipt is a waveform of your design in the test that failed. Go through it from the left, and look for the first moment when an output isn't what the problem asks for. Here `count` is `x` from start to end: it never gets a value.", at: { role: "button", name: "Plot count as a line" }, shot: true, wide: 430 },
        { say: "For many problems, each output is drawn twice: **yours** and **expected**. Red bands show where they differ, and **Trace the bug** takes you to the line in your code." },
        { say: "Press **Run** to use the tests you can see, in `tb.v`.", at: { role: "button", name: "Run" }, do: "click", see: { text: "Simulation finished successfully" } },
        { say: "Read **Output**. There's a line for each thing that was tested. `got` is what your design gave, and `exp` is what it should have been. Don't go by the green **PASS** above: it only means that the run got to its end.", at: { text: "reset: got x" }, shot: true },
        { say: "**Explain my failure** asks the AI tutor about it. It helps you find the mistake, but it doesn't give you the answer.", at: { role: "button", name: "Explain my failure" } },
      ],
      trouble: [{ q: "It says DOESN'T COMPILE.", a: "Nothing ran, because of a mistake in how the code is written. The receipt gives the line, such as `design.v:3: syntax error`. If that line looks right, check the end of the line above it for a missing `;`." }],
    },
    {
      id: "earlier-attempts", title: "Go back to an earlier attempt", page: "/problems/inverter", who: "learner", words: "history undo previous version restore load diff compare submissions attempts",
      steps: [
        { say: "Every **Run** and **Submit** is kept. Press **Run**, and it's added to **Your Attempts** on the left.", at: { role: "button", name: "Run" }, do: "click", see: { role: "button", name: "Diff" }, shot: "after" },
        { say: "Now change something in `design.v`. A comment above `endmodule` will do, such as `// a new idea`.", at: { text: "design.v" }, do: { edit: ["endmodule", "    // a new idea\nendmodule"] } },
        { say: "Press **Diff** beside an attempt to compare it with what's in the editor now.", at: { role: "button", name: "Diff" }, do: "click", see: { role: "button", name: "Load this attempt" }, shot: "after", wide: 1366 },
        { say: "The attempt is on the left, and your code now is on the right. Press **Load this attempt** to go back to it.", at: { role: "button", name: "Load this attempt" }, do: "click" },
        { say: "**Load** in the list does the same without showing you the difference. It asks before it replaces your code.", at: { role: "button", name: "Load" } },
      ],
      trouble: [{ q: "An old attempt isn't in the list.", a: "It shows your 20 newest attempts at this problem." }],
    },
    {
      id: "daily-challenge", title: "Do today's daily challenge", page: "/dashboard", who: "learner", words: "streak daily problem bonus xp every day freeze",
      steps: [
        { say: "Every day there's one problem for everyone. It's the first card on your dashboard until you solve it.", at: { text: "XP today" }, shot: true },
        { say: "Press **Solve it**.", at: { role: "link", name: "Solve it" }, do: "click", see: { role: "button", name: "Submit" } },
        { say: "Solve it like any other problem, and press **Submit**. You get 50 XP on top of what the problem gives." },
        { say: "Solving it on days in a row makes a streak. Every 7 days in a row, you earn a streak freeze, which saves your streak if you miss a day. You can keep 2." },
      ],
      trouble: [
        { q: "When does the next one start?", a: "At midnight UTC. In India, that's 5:30 in the morning." },
        { q: "Today's is too hard for me.", a: "It can come from any level. Have a look at its hints, or leave it and try again tomorrow." },
      ],
    },
    {
      id: "editorial-and-discussion", title: "Read the editorial and discuss a problem", page: "/problems/half-adder", who: "learner", setup: true, words: "comment solution explanation forum talk other people answer post",
      steps: [
        { say: "Once you've solved a problem, **Editorial & Discussion** opens on the left of its page. Before that it's locked, so that nobody sees the answer by accident.", at: { role: "heading", name: "Editorial & Discussion" }, shot: true, wide: 430 },
        { say: "If we've written an editorial, it comes first. It explains how to think about the problem. Under it is what other people wrote." },
        { say: "Say how you did it, or ask something. Everyone who can read this has solved the problem too.", at: { role: "textbox", name: "Write a comment" }, do: { fill: "Thanks, the truth table helped me as well." } },
        { say: "Press **Post**.", at: { role: "button", name: "Post", exact: true }, do: "click", see: { role: "button", name: "Hold to delete your comment" }, shot: "after" },
        { say: "Changed your mind? Keep **Hold to delete** pressed until it's gone.", at: { role: "button", name: "Hold to delete your comment" } },
      ],
      trouble: [
        { q: "I can read, but not post.", a: "Posting comments isn't available if you're under 18." },
        { q: "Someone wrote something rude.", a: "Press **Report** beside it. A comment is hidden after three people report it, until an admin has looked at it." },
      ],
    },
    {
      id: "smallest-design", title: "See how small your design is", page: "/problems/mux-8to1", who: "learner", setup: true, words: "leaderboard gates area optimise optimize score ranking best board",
      why: "Two designs can both be right, and one can need twice the hardware. This board shows who solved it with the fewest gates.",
      steps: [
        { say: "Solve the problem first. Your design is then turned into gates and counted, and **Smallest Design** on the left has your score.", at: { role: "heading", name: "Smallest Design" }, shot: true, wide: 430 },
        { say: "Fewer gates is better. If two people have the same number, the one with the lower **depth** is first. Depth is how many gates a signal goes through on the longest way.", at: { text: "Your best:" } },
        { say: "**Chip area** ranks the same designs by how much space they'd take on a real chip.", at: { role: "tab", name: "Chip area" }, do: "click", see: { text: "Smaller area wins" }, shot: "after", wide: 430 },
        { say: "**After layout** goes further: we place every cell and draw every wire. You're only on that board if you ask for it.", at: { role: "tab", name: "After layout", exact: true }, do: "click", see: { role: "button", name: "Lay out my solution" }, shot: "after", wide: 430 },
      ],
      trouble: [{ q: "I have a better idea now.", a: "Submit again. The board keeps your best accepted design." }],
    },
    {
      id: "arena-problem", title: "Try an Arena problem", page: "/arena", who: "learner", server: true, words: "interview practice hard fsm challenge testbench own tests",
      why: "Arena problems are closer to an interview. There are no hints, and you write your own tests.",
      steps: [
        { say: "Press **Easy** to see where to start.", at: { role: "button", name: "Easy" }, do: "click", shot: "after", wide: 1200 },
        { say: "Open **Three Consecutive Heads Detector**.", at: { role: "link", name: "Three Consecutive Heads Detector" }, do: "click", see: { role: "button", name: "Submit" } },
        { say: "The problem is on the left. Write your design in `design.v`, and your tests in `tb.v`. Pasting from outside is turned off here, as it is in the other problems.", at: { text: "tb.v" }, shot: true, wide: 1366 },
        { say: "Press **Run** to try your design with your own tests.", at: { role: "button", name: "Run" }, do: "click", see: { text: "Simulation finished successfully" } },
        { say: "Press **Submit** to have it marked with our hidden tests. The top of the page says how many of them it passed.", at: { role: "button", name: "Submit" }, do: "click", see: { text: "/5" }, shot: "after" },
        { say: "Under the problem's title you can open your attempts, the smallest-design board, and the discussion.", at: { text: "Smallest-design leaderboard" }, shot: true },
      ],
      trouble: [
        { q: "What is **Fix the bug**?", a: "If the Arena has that tab, it has designs you've already solved, with one line broken. Each one opens after you solve the original." },
        { q: "I want to start again.", a: "Press **Reset** at the top. Your code is replaced with what was there at the beginning." },
      ],
    },
    {
      id: "join-a-contest", title: "Take part in a contest", page: "/contests", who: "learner", setup: true, words: "competition race timed penalty live rules enter register",
      steps: [
        { say: "In a contest, everyone gets the same problems for a limited time. Each row says when it starts, how long it lasts, and how many problems it has.", at: { role: "heading", name: "Contests" }, shot: true },
        { say: "If it says **upcoming**, you can open it and see the time left. The problems appear when it starts." },
        { say: "You don't sign up. You're in as soon as you press **Submit** on one of its problems while it's running. A problem you solved before the contest has to be submitted again." },
        { say: "The person who solves the most problems wins. If two people solve the same number, the one with less penalty is first. Your penalty is the minutes from the start to each solve, plus 20 for each wrong Submit before it. So press **Run** before you Submit." },
        { say: "Open the one that says **running**. If you're following this on the page, the guide closes there, because the clock is on.", at: { role: "link", name: "running" }, do: "click", see: { role: "heading", name: "Problems", exact: true }, shot: "after" },
      ],
      trouble: [
        { q: "Nothing is running.", a: "Look for one that says **upcoming**, and come back then. The times are in your own time zone." },
        { q: "Does a wrong Submit always cost time?", a: "Only on a problem you solve in the end. If you never solve it, it adds nothing." },
      ],
    },
    {
      id: "contest-standings", title: "See how a contest went", page: "/contests", who: "learner", setup: true, words: "standings results rank position winner score table leaderboard",
      steps: [
        { say: "Contests that are over stay in the list, and say **ended**.", at: { role: "link", name: "ended" }, shot: true },
        { say: "In the standings, each person has a row: their place, how many problems they solved, and their penalty in minutes. Then there's a column for each problem." },
        { say: "**+** means solved at the first try. **+2** means solved after 2 wrong ones, and **−1** means one wrong Submit and not solved. The small number is the minute it was solved." },
        { say: "Open the contest to see them. Your own row is in green.", at: { role: "link", name: "ended" }, do: "click", see: { role: "heading", name: "Standings" }, shot: "after", wide: 1200 },
      ],
      trouble: [
        { q: "Can I see them while it's running?", a: "Yes, on the same page. They update every 15 seconds." },
        { q: "I'm not in the standings.", a: "Only people who pressed **Submit** during the contest are." },
        { q: "Can I still try the problems?", a: "Yes. Open them from the contest's page. They count for your own progress, but the standings don't change." },
      ],
    },
    {
      id: "read-a-report", title: "Run Python on a chip's report", page: "/scripts", who: "visitor", words: "python script timing report slack setup sta librelane openroad log parse automation",
      why: "Building a small chip leaves 700,000 lines of reports. Chip engineers read them with scripts like this one.",
      steps: [
        { say: "This is a chip we built. The light follows a signal through it, along the real wires, and waits as long in each cell as the report says. Drag across the bars, or press the **End** key, to follow another path.", at: { role: "slider", name: "Which path" }, do: { press: "End" }, see: { text: "Path 60 of 60" }, shot: "after", wide: 1366, tall: 820 },
        { say: "**Show it in the report** takes you to the lines that this path comes from.", at: { role: "button", name: "Show it in the report" }, do: "click" },
        { say: "This is a timing report of a real chip, as the tools wrote it. Each path in it ends with its **slack**, the time left over.", at: { text: "report_checks -path_delay max (Setup)" } },
        { say: "Press **Run**. The first time, Python itself has to arrive, which takes a few seconds.", at: { role: "button", name: "Run", exact: true }, do: "click", see: { text: "-0.40 ns" }, shot: "after", wide: 1366, tall: 760 },
        { say: "The script is yours to change. Make `step` smaller, for example, and the picture gets finer.", at: { role: "textbox", name: "Your Python" }, do: { edit: ["step = 0.05", "step = 0.02"] } },
        { say: "Press **Run** again.", at: { role: "button", name: "Run", exact: true }, do: "click", see: { text: "-0.38 ns" } },
      ],
      trouble: [
        { q: "It says that a line is wrong.", a: "The message names the line, and it turns red in your script. It's Python's own message." },
        { q: "My script never ends.", a: "Press **Stop**. A script that takes longer than 20 seconds is stopped for you." },
        { q: "Can I use numpy or pandas?", a: "No. The page has Python and its standard library, which is enough for all the tasks." },
      ],
    },
    {
      id: "first-script", title: "Get your first script checked", page: "/scripts/failing", who: "learner", words: "python task paths failing worst slack check answer xp hidden files",
      why: "You see the files of one chip. The check tries your script on five others, so it has to work and not just fit.",
      steps: [
        { say: "Read what the script has to print, and press **What it should print for these files** to see it.", at: { role: "button", name: "What it should print for these files" }, do: "click", see: { text: "paths 60" }, shot: "after", wide: 1366, tall: 760 },
        { say: "Write your script here. It's kept in this browser.", at: { role: "textbox", name: "Your Python" }, do: "code" },
        { say: "Press **Run**, until it says that it's right for these files.", at: { role: "button", name: "Run", exact: true }, do: "click", see: { text: "Right for these files." } },
        { say: "Press **Check my answer**. If it's wrong on another chip, you see which line and what it should have been.", at: { role: "button", name: "Check my answer" }, do: "click", see: { text: "That's it" } },
      ],
      trouble: [
        { q: "It's right for my files, but the check says no.", a: "Another chip has something yours doesn't: no failing paths at all, say, or a corner that is worse. The answer names the line that differs." },
        { q: "Do spaces and the last decimal matter?", a: "Extra spaces don't, and neither do empty lines at the end. A number with decimals may be off by one in its last place." },
      ],
    },
  ],
};
export default chapter;
