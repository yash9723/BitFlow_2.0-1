import type { Chapter, Step } from "@/lib/guide/types";

// Tours are off inside a mock and on /skills (GRADED in lib/guide/types.ts): what happens there is told in steps with only words.
const RULES: Step = { say: "Press **Start the clock**. In spite of its name, it only opens the rules. No time is running yet.", at: { role: "button", name: "Start the clock" }, do: "click", see: { role: "checkbox", name: "I understand how the mock is timed" } };

const chapter: Chapter = {
  slug: "interviews",
  title: "Interviews and credentials",
  about: "Practise for a chip design interview, take a timed test, and get a certificate that other people can check.",
  tasks: [
    {
      id: "practise-questions", title: "Practise interview questions", page: "/interview", who: "learner", words: "prep job topics top 25 fsm fifo questions",
      steps: [
        { say: "**Top 25** is a good place to begin. It has problems from every topic, and each one says if it's Easy, Medium or Hard.", at: { text: "Top 25", exact: true }, shot: true },
        { say: "The topics are below it. Press **State machines** to open its list.", at: { text: "State machines", exact: true }, do: "click", see: { role: "link", name: "Vending Machine FSM" } },
        { say: "The number on the right is how many you've solved. A solved problem gets a tick beside its name.", at: { text: "State machines", exact: true }, shot: true, wide: 1100 },
        { say: "Open a problem, such as **Vending Machine FSM**. There's no clock here, and you can use the hints.", at: { role: "link", name: "Vending Machine FSM" }, do: "click", see: { role: "heading", name: "Vending Machine FSM" } },
        { say: "Read what to build, write it, and press **Submit**. It's marked with hidden tests, the same way as in a mock interview.", at: { role: "button", name: "Submit" }, shot: true },
      ],
      trouble: [{ q: "Which companies ask these?", a: "We don't know, so we don't say. BitFlow chose the problems to cover the usual topics." }],
    },
    {
      id: "start-mock", title: "Start a mock interview", page: "/interview", who: "learner", words: "timed test exam 45 minutes practice interview",
      why: "Solving a problem in your own time is one skill. Solving it with a clock running is another, and it's the one an interview tests.",
      steps: [
        { say: "A mock interview is three problems in 45 minutes: one easy, one medium and one hard. When it can, it picks problems you haven't solved.", at: { role: "heading", name: "Mock interview" }, shot: true },
        RULES,
        { say: "Read the rules. The mock fills your whole screen, and leaving it is a **strike**. The third strike ends it. The next task in this guide says exactly what counts.", at: { text: "It runs in locked mode" } },
        { say: "Tick the box when you've understood them.", at: { role: "checkbox", name: "I understand how the mock is timed" }, do: "click" },
        { say: "Get ready before you go on. Make sure you have 45 minutes, and close anything that might pop up on your screen." },
        { say: "Press **Start now**. The 45 minutes begin at once, and a page opens with **Enter locked mode** on it. Press that within 2 minutes.", at: { role: "button", name: "Start now" }, do: "click", shot: true, wide: 1100, untested: "It starts a 45-minute clock, on a page where tours are off." },
        { say: "Inside, a small bar at the bottom shows the time left, your strikes, and **Q1**, **Q2** and **Q3** for the three problems. Do them in any order. Only **Submit** counts. **Run** is for trying things out." },
        { say: "It ends when the time is up. To stop earlier, press **Report** in the bar, then **End now**." },
      ],
      trouble: [
        { q: "It says my browser can't go fullscreen.", a: "Some phone browsers can't. Use a computer or a tablet." },
        { q: "I can't paste my code.", a: "Pasting from outside the editor is turned off. You can still copy and paste inside it." },
        { q: "Submit tells me less than it usually does.", a: "That's on purpose. In a mock you see if your answer passed, but not what a hidden test gave. You also get 15 submits for each problem, so test with **Run** first." },
        { q: "Where did the hints and the AI tutor go?", a: "They're closed until the mock ends. Then they open again." },
      ],
    },
    {
      id: "strikes", title: "Know what counts as a strike", page: "/interview", who: "learner", words: "locked mode rules fullscreen cheating warning leave tab switch end",
      why: "Mock interviews and skill assessments run in locked mode. Three strikes end the test, so read this before you start one.",
      steps: [
        { ...RULES, shot: "after", wide: 1100 },
        { say: "**Leaving the page is a strike.** That means another tab, another window or another program. It counts at once. A program that jumps in front of the page counts too, so close the ones you don't need first." },
        { say: "**Leaving full screen is a strike** if you don't come back within 5 seconds. A box appears with **Return to fullscreen**. Press it in time and nothing is counted." },
        { say: "**Opening the test in a second place is a strike.** If you open it in another tab or on another device, the new one takes over, and the first one can't submit any more. Taking it back is one more strike." },
        { say: "**Staying away is a strike.** After **Start now** you have 2 minutes to press **Enter locked mode**. If you close or reload the page, come back and press it again within 20 seconds." },
        { say: "You get a warning for the first strike and for the second. The third ends the test immediately. What you'd already solved in a mock still shows in the report. An assessment with three strikes doesn't pass." },
        { say: "**These are not strikes:** moving between the problems, opening **Report** in the bar at the bottom, a **Run** or a **Submit** that fails, and the box that asks if you really want to end." },
        { say: "Press **Cancel** to go back. You haven't started anything.", at: { role: "button", name: "Cancel" }, do: "click" },
      ],
      trouble: [
        { q: "My internet stopped in the middle.", a: "Stay on the page. Losing the connection isn't a strike, but the clock keeps going, and you can't submit until you're back online." },
        { q: "Can I look at the rest of BitFlow during the test?", a: "No. Every other page is closed until the test ends, and shows you the way back to it." },
        { q: "I'm under 18.", a: "Your mock interview isn't locked and isn't recorded, so there are no strikes. The problems and the 45 minutes are the same." },
      ],
    },
    {
      id: "mock-report", title: "Read your mock interview report", page: "/interview", who: "learner", setup: true, words: "result score past mocks history notes gates",
      steps: [
        { say: "When a mock ends, its report opens. You can find it again under **Past mocks**, with the newest one first.", at: { role: "heading", name: "Past mocks" } },
        { say: "Press a line to open that report. Here's how to read it.", at: { role: "link", name: "/3 solved" }, shot: true },
        { say: "At the top is how many you solved and how long you took. If you had strikes, each one is listed with its time and its reason." },
        { say: "Below is a line for each problem. **Solved at** is the minute your correct answer came in. **Submits** is how many tries that took." },
        { say: "**Gates** is how big your design is. It counts the two-input gates and multiplexers (switches that pick one of two inputs) that your code turns into. Fewer means smaller." },
        { say: "**Notes** has something in it only if the recording of your typing showed something unusual, such as a large paste or a long time away. It isn't a judgement. A dash means there's nothing to say." },
        { say: "Hints, editorials (the explained solutions) and the AI tutor are open again now. Go back to the problem you missed while you still remember where you got stuck." },
      ],
      trouble: [{ q: "Who can see my report?", a: "Its link opens only for you. If you send it to someone else, they get an error." }],
    },
    {
      id: "skill-assessment", title: "Take a skill assessment", page: "/interview", who: "learner", words: "verified skills test foundation practitioner advanced recorded replay employer level",
      why: "An assessment is a short test that proves one skill at one level, for example state machines at Practitioner. You can show the result to an employer.",
      steps: [
        { say: "**Verified skills** opens the list of skills. The page has no tour, because it's where the test begins. Read the rest of this first.", at: { role: "link", name: "Verified skills" }, shot: true },
        { say: "Pick a skill, then a level: **Foundation**, **Practitioner** or **Advanced**. You'll see only the levels that have enough problems for a test." },
        { say: "The rules open first. Tick the box to say you've understood them, then press **Start now**. The clock starts then, and not before." },
        { say: "You get two problems and 45 minutes. To pass, you have to solve both." },
        { say: "It runs in locked mode, with the same strikes as a mock interview. Three strikes end it, and then it doesn't pass, even if you'd solved both." },
        { say: "**What's recorded:** every change you make in the editor, every paste and how long it was, and each time you leave the page or come back. Your camera, your microphone and your screen are not recorded." },
        { say: "The report says **Passed** or **Not passed**, and you can replay the recording from there. You and BitFlow's admins can see it. Other people can't, unless you pass, get the credential and tick **Let people with the credential link replay it**." },
        { say: "If you passed, press **Get signed credential** on the report. That gives you a link you can send to anyone." },
      ],
      trouble: [
        { q: "Can I try again?", a: "Yes. You can take the same skill and level again 24 hours after you started. Other skills and levels don't have to wait." },
        { q: "It says assessments are for learners 18 and over.", a: "They're recorded, so they're for adults only. Everyone can earn certificates, and levels from practice." },
        { q: "Can I get a level without a timed test?", a: "Yes. Levels also come from the problems you solve. Foundation needs three solved problems in that skill. The page says what the next level still needs." },
      ],
    },
    {
      id: "certificate", title: "Earn a certificate and share it", page: "/profile", who: "learner", setup: true, words: "track complete claim linkedin pdf print resume cv download",
      steps: [
        { say: "Your profile lists the certificate tracks. A track is a set of problems, and the number shows how many of them you've solved.", at: { role: "heading", name: "Certificates and skills" }, shot: true, wide: 1200 },
        { say: "When you've solved every problem in a track, press **Claim** beside it. For **Board Lab** and **Digital Electronics** you finish lessons instead.", at: { role: "button", name: "Claim" }, do: "click", see: { role: "link", name: "View", exact: true }, shot: "after" },
        { say: "Press **View** to open it.", at: { role: "link", name: "View", exact: true }, do: "click", see: { text: "Certificate of completion" }, shot: "after" },
        { say: "Press **Copy link** to share it. The page opens for anyone who has the link, without an account.", at: { role: "button", name: "Copy link" }, do: "click", see: { text: "Link copied" } },
        { say: "**Add to LinkedIn** opens LinkedIn with the name, the date and the link filled in. You finish it there.", at: { role: "link", name: "Add to LinkedIn" } },
        { say: "For paper or a file, press **Print / Save as PDF** and choose what you want in the box that opens.", at: { role: "button", name: "Print / Save as PDF" }, do: "click", untested: "It opens the computer's own print box." },
      ],
      trouble: [
        { q: "It shows my username, not my name.", a: "Certificates always carry your username. If you're under 18, it says **Student** and four characters, so that your username stays private." },
        { q: "I've done them all, but I can't claim.", a: "Only answers accepted by **Submit** count. Open the track's problems and look for one without a tick." },
      ],
    },
    {
      id: "credential", title: "Show a signed credential, or check someone's", page: "/profile", who: "learner", setup: true, words: "verify valid withdrawn fake employer signature proof jwt check",
      why: "A credential is a page that says what someone proved, with a digital signature from BitFlow. The signature is how you know nobody made it up.",
      steps: [
        { say: "Your credentials are on your profile, under **Verified skills**. **Skills and assessments** is where you get one: for a level you've reached, an assessment you passed or a track you finished.", at: { text: "Signed credentials can be checked by anyone" }, shot: true, wide: 640 },
        { say: "Press one to open it. The address of that page is the link to send.", at: { role: "link", name: "Combinational logic: Foundation" }, do: "click", see: { role: "heading", name: "What it took" } },
        { say: "Everyone who opens the link sees this same page. **Evidence** lists the problems behind it, so an employer can read them.", at: { role: "heading", name: "Evidence" }, shot: true },
        { say: "If someone sends you a credential, look at the word at the top. BitFlow checks the signature again each time the page is opened. **Valid** means it's real. **Withdrawn** means the owner took it back. **Signature doesn't match** means don't trust it." },
        { say: "A picture or a PDF of a credential proves nothing. Ask for the link, and look at the address: it has to be on `bitflowvlsi.com`." },
        { say: "Programmers can check the signature themselves. **Check it yourself** says how.", at: { text: "Check it yourself" }, do: "click", see: { text: "The credential is a JWT" } },
      ],
      trouble: [
        { q: "I don't want it on my profile.", a: "Open **Skills and assessments** and untick **On my public profile** beside it. The link keeps working." },
        { q: "Can I take one back?", a: "Yes. Press **Withdraw** beside it on the same page. Its link then says it was withdrawn. Think first, because you can't get that one again." },
      ],
    },
  ],
};
export default chapter;
