import type { Chapter } from "@/lib/guide/types";

const chapter: Chapter = {
  slug: "start",
  title: "Start here",
  about: "Look around, make an account and solve something. About half an hour in all.",
  tasks: [
    {
      id: "look-around", title: "Look around without an account", page: "/", who: "visitor", words: "try demo free visitor guest",
      steps: [
        { say: "One line of Verilog paints the front page, running as logic gates in your browser. Press **&** and the picture changes.", at: { role: "button", name: "x AND y" }, do: "click", shot: "after" },
        { say: "Or type a line of your own with x, y and t. Everything further down follows it: the waveform, the gates and the board. After those come robots to fight and a CPU to build.", at: { role: "textbox", name: "The line of Verilog" }, do: { fill: "(x > y ? x - y : y - x) + t" } },
        { say: "Try today's puzzle. You guess the line of Verilog that draws a wave.", at: { role: "link", name: "Solve today's wave" }, do: "click", see: { role: "heading", name: "Wave of the Day" }, shot: true },
      ],
      trouble: [{ q: "What needs an account?", a: "The Sandbox, solving problems, contests, and anything that's saved: projects, progress, XP and certificates. Accounts are free." }],
    },
    {
      id: "sign-up", title: "Make a free account", page: "/login?mode=register", who: "visitor", words: "register sign up create login",
      steps: [
        { say: "Pick a **username**. Other people can see it, so don't use your full name if you'd rather not.", at: { role: "textbox", name: "Username" }, do: { fill: "{name}" } },
        { say: "Add your **email**. We send one link to confirm it, and you can start before you've opened it.", at: { role: "textbox", name: "Email" }, do: { fill: "{email}" } },
        { say: "Choose a **password** you don't use anywhere else.", at: { role: "textbox", name: "Password" }, do: { fill: "guide-test-Pass-9417" } },
        { say: "Choose the **month** you were born.", at: { role: "combobox", name: "Birth month" }, do: { choose: "January" }, shot: true },
        { say: "And the **year**. If you're under 18, you'll get a link to send to a parent or guardian, because they need to agree.", at: { role: "combobox", name: "Birth year" }, do: { choose: "2000" } },
        { say: "Read the privacy notice, then tick the box if you agree.", at: { role: "checkbox", name: "I have read the privacy notice" }, do: "click" },
        { say: "Press **Create Profile**. You're signed in straight away.", at: { role: "button", name: "Create Profile" }, do: "click", see: { role: "heading", name: "Hello," }, shot: true },
      ],
      trouble: [
        { q: "It says I was too quick.", a: "The form turns away anything that fills it in faster than a person could. Wait a few seconds and press the button again." },
        { q: "The email didn't arrive.", a: "Look in your spam folder first. You can send it again from **Settings**, under **Notifications**." },
      ],
    },
    {
      id: "first-problem", title: "Solve your first problem", page: "/problems", who: "learner", server: true, words: "practice exercise submit answer",
      steps: [
        { say: "Every practice problem is in this list. Search for `first wire`.", at: { role: "searchbox", name: "Search problems" }, do: { fill: "first wire" } },
        { say: "Open **The First Wire**.", at: { role: "link", name: "The First Wire" }, do: "click", see: { role: "heading", name: "The First Wire" } },
        { say: "What to build is on the left, with examples of what should come out. If you're stuck, there are hints further down.", at: { role: "heading", name: "Constraints" }, shot: true },
        { say: "Your answer goes in `design.v`. Type it above `endmodule`: this one is a single `assign` line that connects the output to the input. Pasting from outside is turned off here, so that it's your own work.", at: { text: "design.v" }, do: "code", shot: true },
        { say: "Press **Run** to try it with the tests you can see. This doesn't count as an answer.", at: { role: "button", name: "Run" }, do: "click", see: { text: "Simulation finished successfully" } },
        { say: "Press **Submit** to have it marked. It's tried with hidden tests as well.", at: { role: "button", name: "Submit" }, do: "click", see: { text: "ACCEPTED", exact: true }, shot: "after", wide: 430 },
      ],
      trouble: [
        { q: "Run passes, but Submit doesn't.", a: "The hidden tests try inputs the visible ones don't. Check the edge cases: all zeros, all ones, and reset in the middle." },
        { q: "How many tries do I get?", a: "As many as you like. Wrong answers don't cost XP." },
      ],
    },
    {
      id: "find-anything", title: "Find anything with one box", page: "/guide", who: "visitor", words: "search palette ctrl k shortcut navigate",
      steps: [
        { say: "Press **Search** at the top of any page, or Ctrl+K (⌘K on a Mac).", at: { role: "button", name: "Search" }, do: "click", see: { role: "combobox", name: "Search" } },
        { say: "Type a few letters of what you want: a page, a tool, a problem, a lesson, a person, or something to do.", at: { role: "combobox", name: "Search" }, do: { fill: "first simulation" }, shot: "after" },
        { say: "Press Enter to open the first one, or use the arrow keys to pick another.", at: { role: "combobox", name: "Search" }, do: { press: "Enter" }, see: { role: "link", name: "Show me on the page" } },
      ],
    },
    {
      id: "dashboard", title: "Find your way round the dashboard", page: "/dashboard", who: "learner", words: "home quests daily layout",
      steps: [
        { say: "Your dashboard is where you land when you sign in. **First steps** is a short list to start with, and it ticks itself off.", at: { text: "first steps" }, shot: true },
        { say: "**Today** has three small goals for the day, and takes you back to whatever you left half done.", at: { role: "heading", name: "Today" }, shot: true },
        { say: "**This week** shows your league and the flashcards that are due.", at: { role: "heading", name: "This week" } },
        { say: "**Workspaces** has everything else, sorted into learning, building and proving.", at: { role: "heading", name: "Workspaces" } },
        { say: "Press **Edit layout** to move sections or hide the ones you don't use.", at: { role: "button", name: "Edit layout" }, do: "click", see: { role: "button", name: "Done" }, shot: "after" },
        { say: "Press **Done** to keep it.", at: { role: "button", name: "Done" }, do: "click" },
      ],
    },
    {
      id: "get-help", title: "Get help on the page you're on", page: "/guide", who: "visitor", words: "question mark support feedback contact report bug",
      steps: [
        { say: "Press **?** at the top of any page.", at: { role: "button", name: "Help with this page" }, do: "click", see: { role: "dialog", name: "Help with this page" }, shot: "after" },
        { say: "It lists what the guide has about that page. Pick one, and it points at the real buttons while you do it.", at: { role: "dialog", name: "Help with this page" } },
        { say: "If the guide doesn't have it, or something is broken, press **Feedback** at the edge of the page. It goes straight to the people who make BitFlow.", at: { role: "button", name: "Feedback" } },
      ],
    },
  ],
};
export default chapter;
