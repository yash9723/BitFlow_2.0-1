import type { Chapter } from "@/lib/guide/types";

const chapter: Chapter = {
  slug: "bench",
  title: "BitFlow Bench",
  about: "See how well AI models write, test and repair Verilog, and measure one yourself.",
  tasks: [
    {
      id: "read-the-board", title: "See how the models did", page: "/bench", who: "visitor", words: "ai llm model benchmark ranking verilog score leaderboard",
      steps: [
        { say: "Every model gets the same tasks, which are published nowhere. Simulation decides what's right, not another AI.", at: { role: "heading", name: "BitFlow Bench" } },
        { say: "This says how each kind of task is marked. Where the bars of two models overlap in the ranking, the difference can be chance.", at: { role: "heading", name: "How it's graded" }, shot: true, wide: 1000 },
        { say: "Open **Write a design** to see what a model is asked. This one is an example and isn't one of the real tasks.", at: { text: "Write a design", exact: true }, do: "click", shot: "after" },
      ],
    },
    {
      id: "run-a-model", title: "Measure a model yourself", page: "/bench", who: "learner", words: "ollama gpt claude gemini local model api key run bench evaluate",
      why: "The model runs on your computer, or wherever you like. BitFlow only gets its answers, and your AI key stays with you.",
      steps: [
        { say: "Make a token with **Send a model's answers to BitFlow Bench** ticked, and sign in with it, as in the chapter about the command line." },
        { say: "Choose a command that reads a question and prints an answer. With Ollama, that's `ollama run` and the model's name. For a model online, write a small script that asks it." },
        { say: "Start. It asks the questions one at a time. A model on your own computer can take hours.", at: { role: "heading", name: "Run a model" }, run: 'bitflow bench run --model "qwen3.5:4b" --cmd "ollama run qwen3.5:4b"', untested: "It needs a model on the computer." },
        { say: "You can stop at any time. The same line carries on where it left off. When every question is answered, you see the score, and it goes on the board with the model's name and your public name." },
      ],
      trouble: [
        { q: "Can I try a question again?", a: "No. The first answer to each one counts, or people could keep the best of many." },
        { q: "The first answer was empty.", a: "The command didn't print anything. Try it by hand first, then start again under another model name." },
      ],
    },
  ],
};
export default chapter;
