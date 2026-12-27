import type { Chapter, Step } from "@/lib/guide/types";

const SWAP: Step = { say: "Press **Swap in my …**. Its name says which part goes in. Your Verilog becomes gates in your browser. The first time, that downloads about 6 MB of tools.", at: { role: "button", name: "Swap in my" }, do: "click", see: { role: "heading", name: "of 4 parts are yours" } };

const chapter: Chapter = {
  slug: "cpu",
  title: "Your own CPU",
  about: "Play Snake on a processor, then replace it with your own hardware, one part at a time.",
  tasks: [
    {
      id: "play-snake", title: "Play Snake on a processor", page: "/core", who: "visitor", words: "game riscv risc-v boot breakout life plasma keyboard arrows",
      why: "A processor, or CPU, is the part of a computer that runs programs. This one is small enough to design yourself.",
      steps: [
        { say: "Snake starts by itself. Every move is worked out by a RISC-V processor in your browser. RISC-V is a set of instructions that anyone may build a processor for.", at: { role: "img", name: "Snake on a 32 by 32 pixel screen" }, shot: true },
        { say: "Click the screen to play it yourself.", at: { role: "img", name: "Snake on a 32 by 32 pixel screen" }, do: "click" },
        { say: "Press an arrow key, or W, A, S or D. From then on you steer.", at: { role: "img", name: "Snake on a 32 by 32 pixel screen" }, do: { press: "ArrowUp" }, see: { text: "Arrow keys or WASD turn it." } },
        { say: "There are three more programs. Press **Breakout** for another game.", at: { role: "button", name: "Breakout" }, do: "click", see: { role: "heading", name: "Inside Breakout" } },
        { say: "This line says how many instructions the processor can run in a second, and how many the program needs. An instruction is one small step, such as adding two numbers.", at: { text: "Breakout needs" }, shot: true },
      ],
      trouble: [
        { q: "The arrow keys do nothing.", a: "Click the game's screen first. The keys only go to the game when nothing else on the page is selected." },
        { q: "I'm on a phone.", a: "Four arrow buttons appear under the screen." },
      ],
    },
    {
      id: "step-through", title: "Follow a program one instruction at a time", page: "/core", who: "visitor", words: "assembly registers step pause debug inside riscv",
      steps: [
        { say: "Pick a program, such as **Game of Life**, and let it run for a moment.", at: { role: "button", name: "Game of Life" }, do: "click", see: { text: "Generation 1" } },
        { say: "Press **Pause**. The processor stops between two instructions.", at: { role: "button", name: "Pause", exact: true }, do: "click", see: { role: "button", name: "Play", exact: true } },
        { say: "Press **Step one instruction**. The processor runs one line of the program, then stops again. Press it as often as you like.", at: { role: "button", name: "Step one instruction" }, do: "click", shot: true },
        { say: "Further down is the whole program, in assembly language: one line for each instruction. The shaded line is the one that runs next.", at: { role: "heading", name: "Inside Game of Life" }, shot: true },
        { say: "**Registers** are the 32 small stores inside the processor. If the last instruction changed one, it's a different colour from the rest.", at: { role: "heading", name: "Registers", exact: true } },
        { say: "Press **Play** to let it run again.", at: { role: "button", name: "Play", exact: true }, do: "click", see: { role: "button", name: "Pause", exact: true } },
      ],
    },
    {
      id: "swap-in-a-part", title: "Put your own hardware in the processor", page: "/core", who: "learner", setup: true, words: "alu register file immediate generator branch unit swap part riscv track software",
      why: "The processor starts out as software. Each part you design in Verilog can take the place of a software one, so you can watch your own circuit run a game.",
      steps: [
        { say: "The processor is drawn as a chip, with a block for each part. Striped blocks are still software. When you've built a part, its block says **yours is ready**.", at: { role: "button", name: "Branch unit" }, shot: true },
        { say: "Each part is one step of the RISC-V track in **Problems**. The ALU does the arithmetic, the registers hold numbers, the immediates are the numbers written inside instructions, and the branch unit decides when to jump. This button opens the next one to build.", at: { role: "link", name: "build the" } },
        { ...SWAP, say: `When your solution is accepted, come back here. ${SWAP.say}` },
        { say: "Your block now shows its real gates, one mark for each. It gets brighter when the program uses it more.", at: { role: "button", name: "yours, " }, shot: true },
        { say: "Press a block to take that part out or put it back. **Back to software** takes them all out.", at: { role: "button", name: "Back to software" }, do: "click", see: { role: "heading", name: "The processor" } },
      ],
      trouble: [
        { q: "There's no button to swap anything in.", a: "You need an accepted solution, written in Verilog, to one of steps 1 to 4 of the RISC-V track. Sign in with the account you solved it with." },
        { q: "How do I replace the whole processor?", a: "Finish step 6, the complete CPU. Then **Boot my whole CPU** appears here, and your design runs the programs by itself." },
        { q: "The game is slower with my part in it.", a: "Gates take more work to simulate than software. The line above the chip says when a design is too slow for full speed." },
      ],
    },
    {
      id: "find-a-wrong-part", title: "Find out what your part got wrong", page: "/core", who: "learner", setup: true, words: "bug fault mistake wrong answer red debug broken snake stops",
      why: "Every answer your part gives is compared with the right one while the program runs. So you find out exactly where it first went wrong.",
      steps: [
        SWAP,
        { say: "If your part makes a mistake, the first one is named here: the instruction, its line in the program, what your part said and what's right.", at: { text: "on line" }, shot: true },
        { say: "Look up that line in the program below. It's shaded red. Think about what your circuit does with those two numbers.", at: { role: "heading", name: "Inside Snake" } },
        { say: "Take the part out for now with **Back to software**.", at: { role: "button", name: "Back to software" }, do: "click", see: { role: "heading", name: "The processor" } },
        { say: "Open that step of the RISC-V track again, correct your Verilog and submit it. This page always takes your newest accepted solution." },
      ],
      trouble: [{ q: "Nothing red appears.", a: "Then every answer has been right so far. Try the other programs too, because each one uses different instructions." }],
    },
    {
      id: "break-a-gate", title: "Break one gate and see what happens", page: "/core", who: "learner", setup: true, words: "fault stuck at repair defect test",
      why: "A real chip can have a flaw in a single gate. Here you can see how much one gate matters, and put it right again.",
      steps: [
        SWAP,
        { say: "Press **Break one gate**. One gate of your part, picked at random, now always gives 0 or always gives 1.", at: { role: "button", name: "Break one gate" }, do: "click", see: { role: "button", name: "Repair it" }, shot: true },
        { say: "Watch the program. The page says so if nothing has needed that gate yet. When an instruction does, the first wrong answer is named here. That may be at once, or much later.", at: { text: "on line" }, shot: true },
        { say: "Press **Repair it**. Break one again and it'll probably be another gate.", at: { role: "button", name: "Repair it" }, do: "click", see: { role: "button", name: "Break one gate" } },
      ],
    },
    {
      id: "watch-a-race", title: "Watch two processors race", page: "/core/race/house-single/house-pipeline", who: "visitor", words: "core league pipeline single-cycle faster clock compare",
      why: "A faster clock doesn't always mean a faster processor. A race shows why.",
      steps: [
        { say: "Two of BitFlow's own processors run the same program, each at the speed its gates allow. It's slowed down, so that you can follow it.", at: { role: "heading", name: "BitFlow single-cycle against BitFlow pipeline" } },
        { say: "Each square is one processor's memory, and each dot is a 32-bit word in it. The white dots show where the program is working, until it has finished.", at: { role: "img", name: "Data memory of BitFlow pipeline" }, shot: true },
        { say: "Wait for the end. The winner is named here, with how much faster it was.", at: { text: "wins:" } },
        { say: "Compare the numbers under the two squares. The time is the number of clock cycles multiplied by how long one cycle lasts. So a processor with a slower clock can win if it needs fewer cycles.", at: { text: "Cycles an instruction" }, shot: true, wide: 1300 },
        { say: "Press **Race again** to see it once more.", at: { role: "button", name: "Race again" }, do: "click" },
      ],
      trouble: [{ q: "How do I race other processors?", a: "Open the **Core League**. Press **Race** beside anyone on a board. If you've entered a processor yourself, theirs runs against yours." }],
    },
    {
      id: "enter-the-league", title: "Enter your CPU in the Core League", page: "/core/league", who: "learner", server: true, words: "leaderboard race rv_cpu submit fastest smallest pipeline season",
      why: "The Core League runs everyone's processors on the same programs and ranks them.",
      steps: [
        { say: "These are BitFlow's own designs, under **CPUs to beat**. They hold no places, so you can compare yours with them from the start.", at: { text: "BitFlow multi-cycle", exact: true }, shot: true, wide: 1200 },
        { say: "There are three boards: **Fastest**, **Smallest** and **Best balance**. Press a name to see that board and how it's measured.", at: { role: "button", name: "Smallest" }, do: "click", see: { text: "Silicon area on SkyWater's 130 nm process" } },
        { say: "Your processor goes in this box: a module called `rv_cpu`, and every module it uses. If you've solved step 6 of the RISC-V track, your solution is already here. If you haven't, there's nothing to enter yet: that track gets you there one part at a time.", at: { role: "textbox", name: "Verilog for rv_cpu" }, do: "code" },
        { say: "Press **Enter it**. The design becomes gates, runs test programs made up for you, and is then timed. That takes about twenty seconds.", at: { role: "button", name: "Enter it" }, do: "click" },
        { say: "If anything is wrong, it isn't entered. You're told which instruction went wrong first, what it should have given and what your processor gave.", at: { text: "Not entered." }, shot: true, wide: 1150 },
        { say: "If it's right, you see its clock speed, its area and its place on each board. You can enter as many designs as you like: each board takes your best one." },
      ],
      trouble: [
        { q: "Can other people see my code?", a: "No. They see your username, or the word Student and a short code if you're under 18. They also see the speed and the area, and they can race against it. Only you can see your Verilog." },
        { q: "My place changed, and nobody entered anything.", a: "A season has eight programs, and one more of them counts each week. Your processor was already timed on all eight, so the boards move by themselves every Monday." },
      ],
    },
    {
      id: "run-c", title: "Run C on a small computer", page: "/firmware", who: "visitor", words: "firmware embedded c program led button serial uart interrupt microcontroller arduino board",
      why: "Firmware is the software closest to a chip: it switches pins and listens to buttons. This board shows what each line of it does.",
      steps: [
        { say: "A program is already running. It switches eight LEDs so fast that some look dimmer than others. Under the board you see what each pin does: the more often it's on, the brighter its LED.", at: { role: "img", name: "LEDs on" }, shot: true, wide: 1150, tall: 660 },
        { say: "Press **10 ms** to look closer. Each pin is only ever on or off.", at: { role: "button", name: "10 ms", exact: true }, do: "click" },
        { say: "Press **Type to it** for another program. This one waits for letters.", at: { role: "button", name: "Type to it" }, do: "click", see: { text: "Type something and press Enter." } },
        { say: "Type something here.", at: { role: "textbox", name: "Send to the board" }, do: { fill: "good morning" } },
        { say: "Press **Send**. Each letter interrupts the program, and comes back as a capital.", at: { role: "button", name: "Send", exact: true }, do: "click", see: { text: "GOOD MORNING" }, shot: "after" },
        { say: "Press **Pause**. The board stops between two instructions.", at: { role: "button", name: "Pause", exact: true }, do: "click", see: { role: "button", name: "Go on", exact: true } },
        { say: "Press **Next line** to run a little further. The line it's at is marked in the C.", at: { role: "button", name: "Next line", exact: true }, do: "click", shot: true, wide: 1150, tall: 640 },
        { say: "Press **Go on** to let it run.", at: { role: "button", name: "Go on", exact: true }, do: "click", see: { role: "button", name: "Pause", exact: true } },
      ],
      trouble: [
        { q: "I can't change the program.", a: "You need an account for that, because our server does the compiling. The three programs on the page run without one." },
        { q: "It says it runs at less than its full speed.", a: "Your device can't keep up, most likely because the program runs on your own CPU's gates. It still does the same things, only slower." },
      ],
    },
    {
      id: "first-firmware", title: "Write your first firmware", page: "/firmware/light", who: "learner", server: true, words: "c task led register bit shift compile error gcc check answer xp embedded",
      why: "The first task is one line long. The other 23 go on from there, up to a program that switches between two others.",
      steps: [
        { say: "Write your C here. Task 1 asks for one LED, and `LEDS` is the word that switches them. Each of its lowest eight bits is one LED.", at: { role: "textbox", name: "Your C" }, do: "code", shot: true, wide: 1366, tall: 820 },
        { say: "Press **Compile and run**. The compiler is GCC. If something's wrong, its message appears below and the line turns red.", at: { role: "button", name: "Compile and run" }, do: "click", see: { role: "button", name: "Run it again" } },
        { say: "Look at the board, and at the pins below it: is the right LED on?", at: { role: "img", name: "LEDs on" } },
        { say: "Press **Check my answer**. Your program runs again on our server, and only what the board does counts.", at: { role: "button", name: "Check my answer" }, do: "click", see: { text: "That's it" }, shot: "after" },
      ],
      trouble: [
        { q: "It works on the page, but the check says no.", a: "The check presses buttons at other moments and watches for longer than you did. It tells you what it saw." },
        { q: "How do I run this on my own CPU?", a: "Finish step 6 of the RISC-V track. Then **The one you built** appears under the board. Your program runs on your gates, and the page names the first thing your CPU gets wrong." },
      ],
    },
  ],
};
export default chapter;
