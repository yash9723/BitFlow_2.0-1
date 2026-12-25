import { EXTENSIONS } from "@/lib/downloads";
import type { Chapter } from "@/lib/guide/types";

const file = (id: string) => EXTENSIONS.find((x) => x.id === id)!.file;

const chapter: Chapter = {
  slug: "editors",
  title: "Your editor and browser",
  about: "Solve problems in VS Code, a JetBrains IDE or Neovim, and open Verilog files from GitHub with one click.",
  tasks: [
    {
      id: "vscode", title: "Use BitFlow in VS Code", page: "/tokens", who: "learner", words: "visual studio code cursor vscodium windsurf extension plugin vsix editor",
      why: "The problem, the simulator and the waveform sit beside your code. It also works in Cursor, VSCodium and Windsurf.",
      steps: [
        { say: "Download the extension.", get: file("vscode"), at: { role: "link", name: "VS Code" }, shot: true, wide: 1000 },
        { say: "In VS Code, open **Extensions**, press the three dots at the top, choose **Install from VSIX…** and pick the file." },
        { say: "Make a token with **Read your problems**, **Run simulations**, **Submit answers** and **Run formal checks** ticked. Press Ctrl+Shift+P (Cmd+Shift+P on a Mac), run **BitFlow: Sign in with a token** and paste it." },
        { say: "Press the BitFlow icon at the side and pick a problem. You get `design.v` to write in, the tests you can see, and the task." },
        { say: "Press the play button at the top right to simulate. Mistakes are underlined in your code, and the waveform opens beside it. When it works, run **BitFlow: Submit for grading**." },
      ],
      trouble: [
        { q: "Does it work with my own files?", a: "Yes. Open a Verilog file and run **BitFlow: Simulate**. It asks which testbench to use. **BitFlow: Run formal check** works on any file with assertions." },
        { q: "How do I update it?", a: "It isn't in the marketplace, so it doesn't update by itself. Download it here again and install it the same way." },
      ],
    },
    {
      id: "jetbrains", title: "Use BitFlow in a JetBrains IDE", page: "/tokens", who: "learner", words: "intellij idea clion pycharm webstorm plugin extension editor",
      steps: [
        { say: "Download the plugin. Leave the zip as it is. It needs version 2026.2 or newer.", get: file("jetbrains"), at: { role: "link", name: "JetBrains" } },
        { say: "In your IDE, open **Settings**, then **Plugins**. Press the gear, choose **Install Plugin from Disk…** and pick the zip." },
        { say: "Make a token with **Read your problems**, **Run simulations**, **Submit answers** and **Run formal checks** ticked. In the **Tools** menu, open **BitFlow**, choose **Sign In with a Token…** and paste it." },
        { say: "In the same menu, choose **Open a Problem…**. It makes a folder in your project with `design.v`, the tests you can see, and the task in `README.md`." },
        { say: "Choose **Simulate** to try it, and **Submit for Grading** when it works. The log and the waveform open in the BitFlow window at the bottom." },
      ],
      trouble: [{ q: "It says there's no testbench next to this file.", a: "For files of your own, it looks for `tb.v`, or a name that starts with `tb_` or ends with `_tb`, in the same folder." }],
    },
    {
      id: "neovim", title: "Use BitFlow in Neovim", page: "/tokens", who: "learner", words: "vim nvim lua plugin lazy editor terminal",
      steps: [
        { say: "Install the `bitflow` command and sign in with it first, as in the chapter about the command line. The plugin uses it for everything." },
        { say: "Download the plugin and unzip it somewhere it can stay. You get a folder called `bitflow.nvim`.", get: file("nvim"), at: { role: "link", name: "Neovim" } },
        { say: "Tell your plugin manager where it is. This is for lazy.nvim.", code: '{\n  dir = "~/plugins/bitflow.nvim",\n  config = function()\n    require("bitflow").setup({})\n  end,\n}' },
        { say: "`:BitflowProblems` lists the problems and opens the one you pick. `:BitflowSim` simulates it: errors go to the quickfix list, and the waveform opens in a window." },
        { say: "`:BitflowSubmit` has it marked. `:BitflowFormal` checks the assertions in this file, and `:BitflowToday` shows your streak and your league." },
      ],
      trouble: [{ q: "It can't start the bitflow command on Windows.", a: 'Start it through the Windows shell: `setup({ cmd = { "cmd", "/c", "bitflow" } })`.' }],
    },
    {
      id: "browser", title: "Open a file from GitHub in the Sandbox", page: "/tokens", who: "visitor", words: "chrome edge firefox browser extension gitlab open button import streak",
      why: "A button on every Verilog, SystemVerilog and VHDL file on GitHub and GitLab opens it here, ready to run.",
      steps: [
        { say: "Download the extension and unzip it into a folder that can stay where it is.", get: file("browser") },
        { say: "In Chrome or Edge, open `chrome://extensions`, turn on **Developer mode**, press **Load unpacked** and pick the folder. In Firefox, open `about:debugging`, then **This Firefox**, press **Load Temporary Add-on** and pick `manifest.json`." },
        { say: "Open a Verilog file on GitHub and press **Open in BitFlow**. BitFlow shows you the file and asks before it replaces what's in your Sandbox." },
        { say: "Press the BitFlow button in the browser's toolbar to see your streak, today's challenge and your league. For that it needs a token with **Read your problems** ticked." },
      ],
      trouble: [
        { q: "It's gone from Firefox after a restart.", a: "Firefox forgets add-ons that were loaded this way. Load it again." },
        { q: "What does it see?", a: "Only pages on github.com, gitlab.com and bitflowvlsi.com. The file goes straight from your browser to the Sandbox, not through our servers." },
      ],
    },
  ],
};
export default chapter;
