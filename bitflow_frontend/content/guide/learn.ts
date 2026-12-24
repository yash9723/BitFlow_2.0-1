import type { Chapter } from "@/lib/guide/types";

const QUESTION = "What is the difference between setup and hold time?";

const chapter: Chapter = {
  slug: "learn",
  title: "Learning path and Academy",
  about: "Chapters, quizzes and flashcards, in an order that works.",
  tasks: [
    {
      id: "learning-path", title: "Start the learning path, and carry on later", page: "/learn", who: "learner", words: "course order next lesson resume continue progress where to start beginner",
      why: "The path puts every Academy chapter and every practice problem in one order, so you don't have to decide what comes next.",
      steps: [
        { say: "**Up next** is the lesson you've reached. Under it you can see how much of the path you've done.", at: { role: "heading", name: "Up next" }, shot: true, wide: 1200 },
        { say: "Below is the whole path. Square lessons are chapters to read, and round ones are problems to solve. Press one to see what it covers.", at: { role: "button", name: "Read: Logic Families" }, do: "click", see: { role: "link", name: "Start reading" }, shot: "after", wide: 1200 },
        { say: "Press **Continue learning** to open your next lesson.", at: { role: "link", name: "Continue learning" }, do: "click", see: { role: "link", name: "Your learning path" } },
        { say: "A chapter is done when you pass its quiz, and a problem is done when your design passes its tests. **Your learning path** takes you back to your place.", at: { role: "link", name: "Your learning path" }, do: "click", see: { role: "heading", name: "Learning path", exact: true }, shot: true, wide: 1200 },
        { say: "Next time, open **Learn** at the top of any page. What you've finished is kept in your account, so you can carry on from another computer.", at: { role: "link", name: "Learn", exact: true } },
      ],
      trouble: [
        { q: "I took the quiz, but the chapter isn't ticked.", a: "You need 8 out of 10 or better. Open the chapter and take the quiz again." },
        { q: "Do I have to follow the order?", a: "No. You can open any chapter at any time. **Continue learning** then carries on in the module where you last finished something." },
      ],
    },
    {
      id: "locked-module", title: "Find out what a locked module needs", page: "/learn", who: "learner", words: "lock unlock padlock xp prerequisite practice closed",
      steps: [
        { say: "A module is a group of lessons about one topic. If its problems are locked, the line under its name says what they need: some XP, a problem solved in an earlier module, or both.", at: { text: "Practice is locked." }, shot: true },
        { say: "Press a lesson with a padlock. The box beside the path says how much XP you need, how much you have, and what to do first.", at: { role: "button", name: "Locked. Needs" }, do: "click", shot: "after", wide: 1200 },
        { say: "Chapters are never locked. Reading the ones in a locked module is a good way to get ready for its problems." },
        { say: "To earn XP, solve problems in the modules that are open. Go back to **Continue learning** for the next one.", at: { role: "link", name: "Continue learning" } },
      ],
      trouble: [{ q: "I already know this part.", a: "Open **Problems** at the top of the page. The same problems are in that list, and modules aren't locked there." }],
    },
    {
      id: "read-a-chapter", title: "Read a chapter and try its live circuits", page: "/academy", who: "visitor", words: "academy theory lesson textbook gate exam digital electronics interactive switch",
      steps: [
        { say: "The Academy has a chapter for each topic, from your first bit to how a chip is made. Press **Beginner** to see only the ones to start with. **Core** is a normal college course, and **GATE** goes further, for the exam.", at: { role: "button", name: "Beginner" }, do: "click", shot: "after" },
        { say: "Open **What Is Digital?**", at: { role: "link", name: "What Is Digital?" }, do: "click", see: { role: "button", name: "Flashcards" } },
        { say: "Circuits in a chapter really work. Scroll down to this one and press the switch **a**. The wire and the lights change with it.", at: { role: "button", name: "a, now 0. Press to flip." }, do: "click", see: { role: "button", name: "a, now 1. Press to flip." }, shot: "after", wide: 1100 },
        { say: "Press **Slow motion**, then a switch, to watch the change travel through the gates.", at: { role: "button", name: "Slow motion" }, do: "click" },
        { say: "To take the circuit apart or add to it, press **Open in the editor**.", at: { role: "button", name: "Open in the editor" } },
        { say: "There are **Practice** questions between the paragraphs. Press an answer, and it tells you why it's right or wrong. They don't count for anything." },
      ],
      trouble: [{ q: "Do I need an account?", a: "Not to read. You need a free one for the quiz and the flashcards, and to have your progress saved." }],
    },
    {
      id: "take-a-quiz", title: "Take a chapter's quiz", page: "/academy/number-systems", who: "learner", words: "test questions score pass finish complete chapter",
      steps: [
        { say: "Read the chapter first. When you're ready, press **Quiz**, under the title.", at: { role: "button", name: "Quiz" }, do: "click", see: { role: "button", name: "Check Answers" }, shot: true, wide: 1100 },
        { say: "Choose one answer for every question. You can change your mind until you check them.", at: { text: "Q1." }, shot: true, wide: 1100 },
        { say: "**Check Answers** is at the end. You can press it once every question has an answer.", at: { role: "button", name: "Check Answers" } },
        { say: "You then see your score, the right answer to each question, and why. With 8 out of 10 or better, the chapter is finished and gets a tick on your learning path." },
      ],
      trouble: [{ q: "How do I try again?", a: "Press **Article**, then **Quiz**. The questions are blank again, and you can do this as often as you like." }],
    },
    {
      id: "flashcards", title: "Remember it with flashcards", page: "/review", who: "learner", words: "review spaced repetition revise memorise cards due anki",
      why: "Each card comes back shortly before you'd forget it, so a few minutes a day is enough.",
      steps: [
        { say: "Read the card and say the answer to yourself first. Then press the card, or the Space key.", at: { role: "button", name: "Question" }, do: "click", see: { role: "button", name: "Good" }, shot: true },
        { say: "Say how well you knew it. Under each button is how long until you see the card again: minutes for **Again**, and days for **Easy**.", at: { role: "button", name: "Good" }, do: "click", see: { text: "1 done" }, shot: true },
        { say: "Go on until there are no cards left for today. A few new ones are added each day, starting with the first chapter." },
        { say: "To learn the cards of one chapter only, open the chapter and press **Flashcards** under its title." },
      ],
      trouble: [{ q: "It says **Nothing due right now**.", a: "You've done today's cards. It also says when the next one is due." }],
    },
    {
      id: "career-roadmap", title: "See the jobs in chip design, and what each one needs", page: "/academy/roadmap", who: "visitor", words: "vlsi career role rtl verification dft physical design analog skills tools",
      steps: [
        { say: "Every card is a job, in the order a chip goes through them, from the first idea to testing the finished chip.", at: { role: "heading", name: "RTL Design Engineer" }, shot: true },
        { say: "Use the buttons at the top to see one part of the work. Press **Front-End (RTL & DV)**: writing the design, and checking it.", at: { role: "button", name: "Front-End (RTL & DV)" }, do: "click" },
        { say: "Press a card to open it. Try **Design Verification**, the people who look for bugs before the chip is made.", at: { role: "heading", name: "Design Verification (DV) Engineer" }, do: "click", see: { role: "button", name: "Back to Roadmap" } },
        { say: "You see what the job is, what to study, and the languages and tools people use for it.", at: { role: "heading", name: "Core Academic Theory to Master" }, shot: true, wide: 1000 },
        { say: "Near the end are the parts of BitFlow that help you practise for it.", at: { role: "heading", name: "Recommended BitFlow Practice Modules" }, shot: true },
        { say: "Press **Back to Roadmap** to look at another one.", at: { role: "button", name: "Back to Roadmap" }, do: "click" },
      ],
      trouble: [{ q: "My ticks are gone.", a: "The boxes beside each topic are only kept while the page is open." }],
    },
    {
      id: "ask-bitstorm", title: "Ask a question and check the sources", page: "/ask", who: "learner", words: "bitstorm ai answer explain help doubt citation question",
      steps: [
        { say: "Type a question about Verilog, digital logic, timing or chip design. A full sentence works best.", at: { role: "textbox", name: "Your question" }, do: { fill: QUESTION }, shot: true },
        { say: "Press **Ask**. The answer takes a few seconds.", at: { role: "button", name: "Ask", exact: true }, do: "click", see: { role: "heading", name: "Sources" } },
        { say: "**Sources** lists the pages the answer comes from. A number in the answer, such as [1], means that line of the list.", at: { role: "heading", name: "Sources" } },
        { say: "An AI writes the answer, so it can be wrong. Open a source and read it before you rely on it.", at: { role: "link", name: "The definitions" }, do: "click", see: { role: "heading", name: "The definitions" }, shot: "after" },
        { say: "If an answer has Verilog in it, nobody has checked that code. **Check it** tells you whether it compiles, and **Open in Sandbox** lets you test it." },
      ],
      trouble: [
        { q: "I got sources, but no answer.", a: "The line above the sources says why. For example, the AI has a daily limit, and it's off during a mock interview. The sources still cover your question." },
        { q: "It says nothing on BitFlow covers that.", a: "Try other words, or a smaller question. It only knows about digital design." },
      ],
    },
    {
      id: "read-an-article", title: "Read a short article", page: "/articles", who: "visitor", words: "explainer blog blocking nonblocking interview questions setup hold uvm fifo",
      steps: [
        { say: "An article explains one topic in a few minutes. Open **Blocking vs nonblocking assignments in Verilog**.", at: { role: "link", name: "Blocking vs nonblocking assignments in Verilog" }, do: "click", see: { role: "heading", name: "The rule, first" }, shot: true },
        { say: "Some have a drawing that goes through code one step at a time. Press **Next** to take a step, or **Play** to watch it.", at: { role: "button", name: "Next" }, do: "click", shot: "after", wide: 1100 },
        { say: "**Questions** has short answers to what people often ask. Press one to open it.", at: { role: "heading", name: "Questions" } },
        { say: "**Keep going** takes you to the Academy chapter, problem or tool about the same thing.", at: { role: "heading", name: "Keep going" }, shot: true },
      ],
    },
  ],
};
export default chapter;
