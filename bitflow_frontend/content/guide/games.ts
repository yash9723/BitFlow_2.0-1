import type { Chapter } from "@/lib/guide/types";

const chapter: Chapter = {
  slug: "games",
  title: "Games and chips",
  about: "Robots run by your Verilog, a daily puzzle, a hardware break-in, and a chip your design can go on.",
  tasks: [
    {
      id: "sumo-practise", title: "Fight a robot in Gate Sumo", page: "/sumo", who: "visitor", words: "practise practice robots ring verilog motor pushover match bout",
      why: "Your Verilog drives a small robot that tries to push another one out of a ring. Practice is free, runs in your browser and needs no account.",
      steps: [
        { say: "The editor already has a small robot in it. It reads where the edge and the other robot are, and sets the speed of two wheels.", at: { role: "region", name: "Your robot" }, shot: true },
        { say: "Everything your robot can see and do is in this table. You can leave out any input you don't use.", at: { role: "heading", name: "What your robot knows" }, shot: true },
        { say: "Choose who to fight. Start with one from **Feather**, the lightest class.", at: { role: "combobox", name: "Who to fight" }, do: { choose: "Bulldozer" } },
        { say: "Press **Fight**. Your code becomes logic gates, and those gates drive the robot. The first time, this downloads the tools it needs.", at: { role: "button", name: "Fight", exact: true }, do: "click", see: { text: "points against" } },
        { say: "A match has three bouts, each from a different start. Press one to watch it. The score is beside its name.", at: { role: "button", name: "Side on" }, do: "click", shot: true },
        { say: "Pushing the other robot out gives 3 points. If the 30 seconds run out, the one nearer the middle gets 1.", at: { text: "points against" }, shot: true },
        { say: "Change one thing in your code and press **Fight** again. Nothing here counts, so try whatever you like. Your code stays in this browser." },
      ],
      trouble: [
        { q: "It says a register starts at another value.", a: "Registers start at 0 here. Give them other values while `rst` is 1." },
        { q: "I lost every bout and can't see why.", a: "Slow the bout down with the speed button, and look at the rows under the ring. They show when your robot saw the edge or the other robot, and what its wheels did." },
      ],
    },
    {
      id: "sumo-enter", title: "Enter your robot against everyone else's", page: "/sumo", who: "learner", server: true, words: "gate sumo ring standings weight class feather middle open rank submit",
      steps: [
        { say: "A robot weighs as much as its circuit: 1 for each logic gate, and 6 for each flip-flop, the part that remembers one bit. Its weight decides which class it can fight in.", at: { text: "A robot weighs its logic gates" }, shot: true },
        { say: "Leave this on **the lightest class it fits**, or pick a heavier class. A robot can't fight in a class that's too light for it.", at: { role: "combobox", name: "in", exact: true }, shot: true },
        { say: "Press **Enter the ring**. The server weighs your robot, then it fights every other robot in its class.", at: { role: "button", name: "Enter the ring" }, do: "click", see: { role: "heading", name: "Your robots" } },
        { say: "Here is your robot, with its place and its score: the share of all possible points it has taken. It gets its name and colour by itself.", at: { role: "heading", name: "Your robots" }, shot: true },
        { say: "**Edit its code** puts it back in the editor. You have one robot in each class, and a new one takes the old one's place.", at: { role: "button", name: "Edit its code" }, do: "click" },
      ],
      trouble: [
        { q: "It says my robot is too heavy for the class.", a: "Make the circuit smaller, or pick a heavier class. Flip-flops add the most, because each one counts as 6." },
        { q: "Can other people see my code?", a: "No. They can watch your robot fight, but only you can see its Verilog." },
        { q: "My place changed.", a: "It changes whenever somebody enters a robot, because everyone fights the new one." },
      ],
    },
    {
      id: "sumo-watch", title: "Watch a fight and see what each robot saw", page: "/sumo/watch/house-yokozuna/house-clockwork", who: "visitor", words: "gate sumo replay bout slow motion sensors trace standings",
      steps: [
        { say: "This is a match between two of BitFlow's own robots. To see anyone else's, press **Watch** beside them in the **Standings** on the Gate Sumo page.", at: { role: "img", name: "Yokozuna against Clockwork" }, shot: true },
        { say: "Pick one of the three bouts.", at: { role: "button", name: "Back to back" }, do: "click" },
        { say: "Press the speed button for slow motion. Press it again for double speed, and once more for normal.", at: { role: "button", name: "Speed 1 times" }, do: "click", see: { role: "button", name: "Speed 0.25 times" }, shot: "after", wide: 1100 },
        { say: "Drag the slider to go to any moment.", at: { role: "slider", name: "Time in this bout" } },
        { say: "Each robot has four rows under the slider. **rim** lights up when it feels the edge, and **sees** when it sees the other robot, brighter when that's closer. The last two are its wheels: above the line is forwards, below is backwards.", at: { role: "img", name: "What each robot saw and did" }, shot: true },
      ],
    },
    {
      id: "wave-today", title: "Play today's Wave of the Day", page: "/wave", who: "visitor", words: "daily puzzle waveform guess verilog line wordle streak par",
      why: "A short puzzle, new every day. You see a waveform and work out the one line of Verilog that makes it.",
      steps: [
        { say: "Each row is a signal, and time runs from left to right in 16 clock cycles. The full rows are the inputs. `y` is the output, and you only see how it starts.", at: { role: "region", name: "The waves" }, shot: true },
        { say: "Type a line that could make `y`. Use the names at the left of the rows. While you type, your own wave is drawn under `y`, so you can see where it's wrong before you use a try.", at: { role: "textbox", name: "Your line of Verilog" }, do: { fill: "0" }, shot: "after" },
        { say: "When your line fits everything you can see, press **Run it**. That's one of your six tries. It stops at the first wrong cycle and shows you what `y` really was there.", at: { role: "button", name: "Run it" }, do: "click", untested: "It only works with a line that fits today's wave, and the wave is a new one every day.", shot: true },
        { say: "There can be more than one right line. This table says what each sign costs in gates. **Par**, beside the button, is the fewest gates we know of.", at: { role: "heading", name: "What a gate costs" } },
        { say: "Missed a day? This link goes back to the wave before.", at: { role: "link", name: "The wave of" } },
      ],
      trouble: [
        { q: "Why can't I press Run it?", a: "Your line doesn't fit yet, or you've tried it already. The sentence above the button says which cycle is wrong, or what it can't read." },
        { q: "Do I need an account?", a: "Not to play. If you're signed in, solving today's wave earns 20 XP." },
        { q: "When does the next one come?", a: "At midnight UTC, which is 5:30 in the morning in India. The page counts down to it when you've finished." },
      ],
    },
    {
      id: "wave-earlier", title: "Play an older wave", page: "/wave/2", who: "visitor", words: "wave of the day previous archive past yesterday answer practise",
      steps: [
        { say: "Every wave so far can still be played. This is the second one. On any wave, a link under **How it works** goes back to the day before.", at: { role: "link", name: "The wave of" } },
        { say: "Start with a simple guess. Type `s`, the name of one of the inputs.", at: { role: "textbox", name: "Your line of Verilog" }, do: { fill: "s" }, see: { text: "It fits everything you can see" }, shot: "after" },
        { say: "Press **Run it**. Each try becomes a row of 16 squares, one for each cycle. The cross marks the first one it got wrong.", at: { role: "button", name: "Run it" }, do: "click", see: { role: "img", name: "right for" }, shot: "after" },
        { say: "This wasn't the answer, but now you know what `y` is in one more cycle. Use it for a better line, and run that. You have six tries here too.", at: { text: "y is really" }, shot: true },
        { say: "If you give up, **This wave's answer** opens it. Today's answer comes out tomorrow.", at: { text: "This wave's answer" } },
      ],
      trouble: [{ q: "Do older waves give XP?", a: "No. Only the wave of the day does, on its own day." }],
    },
    {
      id: "heist-first-job", title: "Take your first job in Silicon Heist", page: "/heist", who: "learner", server: true, words: "ctf security trojan backdoor trigger patch timing leak detector formal hack",
      why: "Every design here hides a weakness, such as a secret way in. You learn to find it, remove it, or write a rule that catches it.",
      steps: [
        { say: "There are four kinds of job: set off the hidden part, remove it, close a leak in the timing, or write a rule that catches it. Each job says how many points it's worth.", at: { role: "heading", name: "Find the trigger" }, shot: true },
        { say: "Open **The debug port that wasn't removed**. It's one of the easy ones.", at: { role: "link", name: "The debug port that wasn't removed" }, do: "click", see: { role: "heading", name: "Your answer" } },
        { say: "Read the story first, then the design under it. All of its Verilog is here, so nothing is kept from you.", at: { role: "heading", name: "The design" } },
        { say: "This job wants a list of inputs: one line for each clock cycle, with each value in hex. To see how it works, type `1 00`. It isn't the answer.", at: { role: "textbox", name: "Trigger sequence" }, do: { fill: "1 00" } },
        { say: "Press **Submit for grading**. A solver tries your answer on the design itself, so any answer that works is right.", at: { role: "button", name: "Submit for grading" }, do: "click", see: { text: "doesn't fire the trojan" }, shot: "after", wide: 640 },
        { say: "Wrong answers don't cost points. To look for the right one, copy the design into the Sandbox and run it with inputs of your own.", at: { role: "link", name: "sandbox", exact: true } },
      ],
      trouble: [
        { q: "It says eight tries a minute.", a: "Wait a minute and carry on. Your answer is still in the box." },
        { q: "How do I read how a job worked?", a: "The writeup opens when you've solved the job. When the season ends, it opens for everyone." },
      ],
    },
    {
      id: "heist-hint", title: "Get a hint for a heist job", page: "/heist/debug-port", who: "learner", words: "silicon heist help stuck clue points cost ctf",
      steps: [
        { say: "Your answer goes here. At the top is what the job is worth to you now, and at the bottom are the hints.", at: { role: "region", name: "Your answer" } },
        { say: "Press **Take hint 1**. The page asks first, and says how many points it costs. That's taken off this job only.", at: { role: "button", name: "Take hint 1" }, do: "click", browser: { asks: "Take it?" }, see: { role: "button", name: "Take hint 2" }, shot: true },
        { say: "The hint stays on the page, also when you come back later, and the job is now worth less. Try again before you take the next one." },
      ],
      trouble: [{ q: "Can I still take a hint after I've solved it?", a: "No, and you don't need one. The writeup explains the whole job." }],
    },
    {
      id: "famous-bug", title: "Watch a famous chip bug happen", page: "/famous-bugs/pentium-division", who: "visitor", words: "pentium fdiv division intel nasa wire telescope history table remainder bugs that made history",
      why: "In 1994 Intel's newest chip got some divisions wrong. This is a divider with the same mistake, and you can see where it happens.",
      steps: [
        { say: "Press **How it was found**. That's the division a mathematics professor noticed in 1994: 1 divided by a number near 824 billion.", at: { role: "button", name: "How it was found" }, do: "click", see: { text: "1.21265962489" }, shot: "after" },
        { say: "The first few digits are right. The red ones are wrong.", at: { text: "This chip says" } },
        { say: "Every dot is what's left to divide, one step after another. The red one fell into an empty row. Move **Step** back to see how it got there.", at: { role: "slider", name: "Step" } },
        { say: "Now press **Two random numbers** as often as you like. It'll get them right: only about one division in 9 billion goes wrong, which is why nobody noticed.", at: { role: "button", name: "Two random numbers" }, do: "click" },
        { say: "Further down, **Now mend it** has three steps. You find a division of your own that fails, mend the table, and write the check that was missing.", at: { role: "heading", name: "Now mend it" } },
        { say: "Every step has a short text, the design, and a box for your answer. A solver judges it, as in Silicon Heist, and you need an account for that.", at: { role: "link", name: "Find another one" } },
      ],
      trouble: [
        { q: "Where's the other one?", a: "On **Famous bugs**, in the menu: the NASA telescope that failed as it was switched on." },
        { q: "Do these count for the Silicon Heist board?", a: "No. They give XP, and that's all." },
      ],
    },
    {
      id: "catch-ai", title: "Find an AI's mistake", page: "/catch/1", who: "visitor", words: "catch the ai artificial intelligence language model llm generated verilog bug wrong test verification counterexample weekly corner case",
      why: "An AI model was asked for a small module. What it wrote builds and passes a simple test, and it's wrong. You look for the input that shows it.",
      steps: [
        { say: "On the left is what the AI was asked for, and below that its own code, word for word.", at: { role: "heading", name: "What it wrote" }, shot: true },
        { say: "This is the simple test it passed. `a` goes in, and `n` says how many 0 bits come before its first 1.", at: { role: "region", name: "The test, case by case" } },
        { say: "Ask what the test left out. Every number in it has a 1 somewhere, so try the one that doesn't: type `0` for the first `a`.", at: { role: "textbox", name: "a in case 1" }, do: { fill: "0" } },
        { say: "Press **Enter**. The AI's design runs in your browser and answers at once.", at: { role: "textbox", name: "a in case 1" }, do: { press: "Enter" }, see: { role: "button", name: "n in case 1 is 7" } },
        { say: "All eight bits of 0 are 0, so `n` should be 8. The design says 7. Press that **7**.", at: { role: "button", name: "n in case 1 is 7" }, do: "click", see: { role: "button", name: "That's wrong" } },
        { say: "Press **That's wrong**. You have five tries at this, and changing the test costs none of them.", at: { role: "button", name: "That's wrong" }, do: "click", see: { role: "heading", name: "What went wrong" }, shot: "after" },
        { say: "Now you can read why, and the line to blame is marked in the code. A new one comes out every Monday on **Catch the AI**." },
      ],
      trouble: [
        { q: "It says the output is right there.", a: "Then the design did what it was asked for in that cycle. It costs one try. If something else in your test is wrong, it tells you so." },
        { q: "I've used all my tries.", a: "The answer comes out when the next one does. After that, the page shows it to anyone who asks." },
        { q: "Do I get XP?", a: "Yes, for finding this week's while you're signed in. Older ones are for practice." },
      ],
    },
    {
      id: "storm-sweep", title: "Compare many versions of one design", page: "/storm", who: "visitor", words: "bitstorm sweep parameters pareto front design space explore architecture area speed",
      why: "Should an adder have 1 stage or 4? BitStorm builds every version you ask for, tests them all and shows which are worth keeping.",
      steps: [
        { say: "There's an example to start from: an adder with a `parameter` called `STAGES`. A parameter is a number you can change without touching the rest of the code.", at: { role: "textbox", name: "Design pipe_adder.v" } },
        { say: "The testbench checks every version. Have it print `ALL TESTS PASSED` when all is well, and `FAIL` when something is wrong. A version that fails isn't measured.", at: { role: "textbox", name: "Testbench", exact: true } },
        { say: "Say which values to try. Type `1, 2, 4` for `STAGES`. A box you leave empty keeps its usual value.", at: { role: "textbox", name: "STAGES" }, do: { fill: "1, 2, 4" }, see: { role: "button", name: "Run 3 variants" }, shot: "after" },
        { say: "Press **Run 3 variants**. Each version is tested, then turned into gates and measured. It all happens in your browser and can take a minute.", at: { role: "button", name: "Run 3 variants" }, do: "click", see: { text: "Measure on Sky130 and save" } },
        { say: "Each dot is one version. The ones on the dashed line are the Pareto front: no other version is better on one measure without being worse on the other. You can change both measures above the chart.", at: { role: "img", name: "the Pareto front is highlighted" }, shot: true },
        { say: "The table has all the numbers, with a star beside the front. Press a heading to sort by it.", at: { role: "button", name: "Gates" }, do: "click", shot: "after" },
        { say: "To keep the result, sign in and press this. Our server tests the versions you ticked again and measures them as real chip cells. You get a page to share, and anyone with its link can read it.", at: { role: "button", name: "and save" }, shot: true },
      ],
      trouble: [
        { q: "It says the testbench sets a value itself.", a: "Then every version would be the same. Give the testbench a parameter with the same name and pass it on, as the example does." },
        { q: "How do I find this page again?", a: "**BitStorm** is on your dashboard, under **Workspaces**. The AI helper has the same name, but it's another tool." },
        { q: "How many versions can I run?", a: "Up to 64 at a time. With two parameters, that's the number of values of one multiplied by the other." },
      ],
    },
    {
      id: "chip-look-inside", title: "Look inside a running chip", page: "/chip", who: "visitor", words: "living chip tile cells zoom layout sky130 watch simulate",
      why: "Each square on this chip is somebody's design, laid out as real logic cells and simulated in your browser.",
      steps: [
        { say: "The whole chip is on the page, and this part tells you about it. Each square is one design, called a tile, and every bar in it is a logic cell at its real place. A cell lights up when its output changes.", at: { role: "region", name: "What you picked" }, shot: true, wide: 1366 },
        { say: "Pick a tile, here in the list or on the chip. Try **Scanner**.", at: { role: "button", name: "Scanner" }, do: "click", see: { role: "heading", name: "Scanner" }, shot: "after", wide: 1366 },
        { say: "Press one of its input bits to take over. The lights under **out** are what the circuit answers.", at: { role: "switch", name: "in[6]" }, do: "click", see: { role: "button", name: "Let it count again" }, shot: "after" },
        { say: "Click any cell in the tile to see what it is, what it works out, and which cells it's wired to.", at: { text: "Click any cell to see what it is" } },
        { say: "To go slowly, press **Pause**, then **One clock cycle** for each step.", at: { role: "button", name: "One clock cycle" } },
        { say: "Press **Whole chip** to come back out.", at: { role: "button", name: "Whole chip" }, do: "click", see: { role: "heading", name: "real cells" } },
      ],
      trouble: [{ q: "I can't see the chip.", a: "Your browser needs WebGL 2 to draw it. The tiles still run without it: pick one from the list." }],
    },
    {
      id: "chip-add", title: "Put your own design on the chip", page: "/chip", who: "learner", words: "living chip tile add layout gates size my design name",
      why: "Your Verilog becomes a finished layout, with every cell placed and every wire drawn, and runs beside everyone else's. Nobody makes it in a factory.",
      steps: [
        { say: "The editor starts with a small counter. A tile has a clock, a reset, 8 inputs and 8 outputs. Change it to something of your own, or for a first try make it count faster: turn `in + 1` into `in + 3`.", at: { role: "region", name: "Add your own" }, do: { edit: ["in + 1", "in + 3"] }, shot: true },
        { say: "Give your tile a name.", at: { role: "textbox", name: "Name", exact: true }, do: { fill: "My counter" } },
        { say: "Press **Check the size**. A tile holds 800 gates, and a flip-flop counts as 6.", at: { role: "button", name: "Check the size" }, do: "click", see: { text: "It fits:" }, shot: "after" },
        { say: "Press **Lay it out and add**. This takes two to five minutes, so keep the page open. It counts as one of your chip layouts for the day.", at: { role: "button", name: "Lay it out and add" }, do: "click", untested: "It would start a real layout, and test runs have no layout machine.", shot: true },
        { say: "Before it goes on, the finished layout runs beside your code with thousands of random inputs. If they ever differ, it doesn't go on. Then you'll find your tile in the list, marked **you**." },
      ],
      trouble: [
        { q: "Can other people see my code?", a: "Not the code. They see your tile's name, your username, its cells and how they're wired, so someone could work out what the circuit does. If you're under 18, they don't see either name." },
        { q: "It says my design is too big.", a: "Use fewer registers first, because each bit of one counts as 6 gates. Then make the logic smaller." },
        { q: "How do I change my tile, or take it off?", a: "You have one tile, and a new design takes the old one's place. **Take it off** removes it, with its layout." },
      ],
    },
    {
      id: "chip-how", title: "See how nine lines of Verilog become a chip", page: "/chip/how", who: "visitor", words: "living chip how it works layout yosys librelane cells fault stuck at clock tree explain",
      steps: [
        { say: "The film at the top shows how we find one broken cell. Below it, the page follows one small counter from its code to its finished layout. Scroll down to read. The drawing beside the text shows what each part is about.", at: { role: "heading", name: "Nine lines of Verilog", exact: true }, shot: true, wide: 1200 },
        { say: "Here each gate gets a real cell and a place on the chip.", at: { role: "heading", name: "Each gate becomes a real cell" } },
        { say: "Near the end you can break the chip. Press **Break one at random**. One cell's output is now stuck, and you're told how soon a test would notice.", at: { role: "button", name: "Break one at random" }, do: "click", see: { text: "oticed in" }, shot: "after", wide: 1200 },
        { say: "Try the same cell stuck at the other value, or click any other cell in the drawing.", at: { role: "button", name: "Stuck at 1" }, do: "click" },
        { say: "This link goes to the page where you can add a design of your own.", at: { role: "link", name: "Put your design on the chip" } },
      ],
    },
    {
      id: "chip-video", title: "Make a video of your own chip", page: "/sandbox", who: "learner", server: true, words: "chip reveal layout gds film record download share finished asic place route",
      why: "When a design in the Sandbox has been laid out, you can see the finished chip and save a short film of how it came together.",
      steps: [
        { say: "Open your design in the Sandbox and press **ASIC**.", at: { role: "button", name: "ASIC" }, do: "click", see: { role: "region", name: "Place and route" } },
        { say: "Under **Place and route**, press **Lay out**. If someone else's layout is running, yours waits and starts by itself.", at: { role: "button", name: "Lay out" }, do: "click", untested: "It would start a real layout, and test runs have no layout machine.", shot: true },
        { say: "When it's done, the pictures of your chip are under the numbers. **Interactive** is the layout itself: zoom in to a single cell, or turn layers on and off." },
        { say: "Press **Make a video of this chip**. It takes about twenty seconds and shows your code, its cells, the layout and its layers of metal. Keep the tab in front while it records." },
        { say: "Press **Download the video** before you leave. The layout, its pictures and the video are only kept while the page is open." },
      ],
      trouble: [{ q: "It says my browser can't save video.", a: "Try a current version of Chrome, Edge, Firefox or Safari." }],
    },
    {
      id: "fab-make", title: "Watch a chip being made", page: "/fab", who: "visitor", words: "fab factory wafer process steps lithography mask etch implant deposition cross section slice manufacturing silicon",
      why: "A chip is made from the bottom up, one film at a time. Here you make a slice of a real one, in the real order.",
      steps: [
        { say: "This is a piece of a small processor, cut open and drawn to scale. The words beside it say what each step does. Point at anything in the chip to see what it is, and drag it to turn it.", at: { role: "heading", name: "Seal the chip" }, shot: true, wide: 1366, tall: 780 },
        { say: "Press **Start from a bare wafer**. The steps play one after another, with a sentence about each.", at: { role: "button", name: "Start from a bare wafer" }, do: "click", see: { role: "button", name: "Stop", exact: true } },
        { say: "Press **Stop** to look at one for longer. It stays there until you press **Go on**.", at: { role: "button", name: "Stop", exact: true }, do: "click", see: { role: "button", name: "Go on", exact: true } },
        { say: "**One step on** and **One step back** move by one. You can also press anywhere in the coloured bar: each block in it is a step.", at: { role: "button", name: "One step on" }, do: "click", shot: "after", wide: 1200 },
        { say: "This is the same piece from above. Drag the white line to cut somewhere else, and the slice there gets made.", at: { role: "heading", name: "Where to cut" } },
        { say: "**Across** turns the line.", at: { role: "button", name: "Across", exact: true }, do: "click" },
        { say: "**Make a video** saves the whole thing as a short film.", at: { role: "button", name: "Make a video" } },
      ],
      trouble: [
        { q: "Can I use my own chip?", a: "Yes. Lay a design out in the Sandbox, and press **See it being made** under the finished layout." },
        { q: "Is that all a real factory does?", a: "No. It takes several hundred steps. We leave out cleaning, measuring and baking, and masks this chip doesn't need. The page says what else is simpler." },
      ],
    },
    {
      id: "fab-wafer", title: "Run a wafer and see why chips break", page: "/fab", who: "visitor", words: "yield dust defect wafer map test coverage escapes cost die size formula fab",
      why: "Not every chip on a wafer works. How many do depends on the dust, the size of the chip and how long you test it.",
      steps: [
        { say: "Dust falls on the wafer while the wires are made. Move **Dust in the air** to choose how much.", at: { role: "slider", name: "Dust in the air" }, do: { press: "ArrowRight" } },
        { say: "Each square on the wafer is one chip. Green ones work, a cross is broken, and a ring is broken without the test noticing.", at: { role: "img", name: "A wafer with" } },
        { say: "Press **Look at a broken chip**, or press one on the wafer.", at: { role: "button", name: "Look at a broken chip" }, do: "click", see: { role: "heading", name: "What happened to this one" }, shot: "after", wide: 1200 },
        { say: "You see the speck on the wires, what it did, and when the test noticed. Go to the next one.", at: { role: "button", name: "Next broken chip" }, do: "click" },
        { say: "Move **Size of one chip**. Bigger chips catch more dust, so fewer of them work.", at: { role: "slider", name: "Size of one chip" } },
        { say: "**Run another wafer** makes one with the same settings and new dust.", at: { role: "button", name: "Run another wafer" }, do: "click" },
      ],
      trouble: [{ q: "Can I make wafers of my own design?", a: "Yes. Write it on the live chip page and press **Make a wafer of it**." }],
    },
    {
      id: "fab-case", title: "Find the machine that breaks the wafers", page: "/fab/case/in-common", who: "visitor", words: "yield engineer detective case wafer map commonality log which machine puzzle fab",
      why: "This is what yield engineers do: compare the wafers that went wrong with the ones that didn't.",
      steps: [
        { say: "Every wafer has a map of its broken chips, and under it the machines it met. Look for wafers that are damaged in the same way.", at: { role: "region", name: "The wafers" }, shot: true, wide: 1200 },
        { say: "Press a machine to mark every wafer that met it. The right one met all the bad wafers and none of the good ones.", at: { role: "button", name: "Mark every wafer that met Printer 1" }, do: "click", see: { text: "Marked: every wafer that met" } },
        { say: "Choose a suspect.", at: { role: "radio", name: "Printer 1" }, do: "click" },
        { say: "Press **That's it**. If it wasn't that one, you get a piece of evidence, and you have two tries left.", at: { role: "button", name: "That's it" }, do: "click", see: { text: "Not Printer 1." }, shot: "after", wide: 1200 },
      ],
      trouble: [{ q: "I'm out of tries.", a: "Press **Show me what it was**. Asking gives no XP. There are seven more cases." }],
    },
  ],
};
export default chapter;
