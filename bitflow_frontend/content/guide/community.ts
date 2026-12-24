import type { Chapter } from "@/lib/guide/types";

const README = `# My counter

Counts up on every clock cycle, and wraps round to 0.

## How to use it
- \`en\`: it counts while this is 1
- \`rst\`: sets it back to 0`;

const chapter: Chapter = {
  slug: "community",
  title: "Profile and community",
  about: "Your page, other people's work, and classes.",
  tasks: [
    {
      id: "profile-picture", title: "Make your profile picture", page: "/settings/profile", who: "learner", words: "avatar photo image pixel face draw upload",
      steps: [
        { say: "Everyone has a small pixel drawing. Yours is here, under **Face**. To change it, press one of the drawings beside **Start from**.", at: { role: "button", name: "Starter sprite mux" }, do: "click", shot: true },
        { say: "Choose what to paint with. Press **ink 2**. The coloured box above it opens a list of colours, if you'd like another one.", at: { text: "ink 2", exact: true }, do: "click" },
        { say: "Click squares in the grid to paint them. While **Mirror** is on, the other half is painted too.", at: { role: "button", name: "Pixel 2,2", exact: true }, do: "click", shot: "after" },
        { say: "Press **Save avatar**.", at: { role: "button", name: "Save avatar" }, do: "click", see: { text: "Saved", exact: true }, shot: "after" },
        { say: "If you're 18 or over, you can use a photo instead. Press **Upload photo**, and move it until the square shows what you want. Other people see it only while your profile is public.", at: { text: "Upload photo", exact: true } },
      ],
      trouble: [{ q: "I don't like what I painted.", a: "Press Ctrl+Z to undo, or **Use default** to go back to the drawing you started with." }],
    },
    {
      id: "bio-and-links", title: "Write your bio and add links", page: "/settings/profile", who: "learner", words: "about me github linkedin website description profile edit",
      steps: [
        { say: "Under **About**, write a line about what you build or what you're learning. There's room for 160 characters.", at: { role: "textbox", name: "Bio" }, do: { fill: "Learning Verilog, one blinking light at a time." }, see: { role: "region", name: "Unsaved changes" } },
        { say: "Add up to four links, such as your GitHub page. Each one has to start with `https://`.", at: { text: "They show as chips under your bio" }, shot: true },
        { say: "Press **Save profile**.", at: { role: "button", name: "Save profile" }, do: "click", see: { text: "Saved", exact: true } },
        { say: "Press **View profile** to see your page.", at: { role: "link", name: "View profile" }, do: "click", see: { role: "region", name: "Key specifications" }, shot: "after" },
      ],
      trouble: [
        { q: "Can other people see it?", a: "Not yet. A new profile is private until you turn on **Public profile** in **Settings**, under **Privacy**." },
        { q: "What else can I add?", a: "Under **Look** there's a banner, a colour, a one-line status and a longer README. They have their own button, **Save look**." },
      ],
    },
    {
      id: "see-it-as-a-visitor", title: "See your profile as other people do", page: "/profile", who: "learner", words: "view visitor public preview who sees",
      steps: [
        { say: "Press **View as visitor**. Your page changes to what other people get, without the hints that only you see.", at: { role: "button", name: "View as visitor" }, do: "click", see: { role: "button", name: "Back to your view" }, shot: "after" },
        { say: "The line at the top tells you whether your profile is public. While it's private, nobody else can open this page.", at: { text: "visitors" }, shot: true },
        { say: "Press **Back to your view** when you've seen enough.", at: { role: "button", name: "Back to your view" }, do: "click", see: { role: "button", name: "View as visitor" } },
      ],
      trouble: [{ q: "How do I make it public?", a: "Open **Settings**, then **Privacy**, and turn on **Public profile**. This is for people who are 18 or over." }],
    },
    {
      id: "write-a-readme", title: "Write a README for a project", page: "/sandbox", who: "learner", words: "readme.md markdown describe document explain project",
      why: "A README says what a project is and how to use it. When you publish the project, it's the first thing people see on its page.",
      steps: [
        { say: "Save the project first. Press **Not saved**.", at: { role: "button", name: "Not saved" }, do: "click", see: { role: "menuitem", name: "Save as a project" } },
        { say: "Pick **Save as a project** and give it a name.", at: { role: "menuitem", name: "Save as a project" }, do: "click", browser: { asks: "Name for this project", answer: "My counter" }, see: { role: "button", name: "My counter" } },
        { say: "Press **+** beside `design.v` and call the new file `README.md`.", at: { role: "button", name: "Add a design file" }, do: "click", browser: { asks: "New file name", answer: "README.md" }, see: { role: "tab", name: "README.md" }, shot: "after" },
        { say: "Write in it what the project does and how to use it. `##` starts a heading, `-` a list, and two stars on each side make a word bold. Here's one to start from.", code: README, at: { role: "tab", name: "README.md" } },
        { say: "Press **Share**. The link you get has your code and the README in it.", at: { role: "button", name: "Share", exact: true }, do: "click", browser: { asks: "Anyone with this link can view and fork this design" } },
      ],
      trouble: [{ q: "I changed the README after I shared it.", a: "Press **Share** again. The link stays the same and gets the new version." }],
    },
    {
      id: "publish-a-project", title: "Publish a project on your profile", page: "/profile", who: "learner", setup: true, words: "repo repository github portfolio explore list share public",
      why: "A published project is called a repo. It has its own address with your name in it, and other people can find it, star it and copy it.",
      steps: [
        { say: "Your profile has to be public first. Then share the project from the Sandbox, open the link you get, and tick **Listed on Explore**. Now it's here, under **Work**. Press its name.", at: { role: "link", name: "My counter" }, do: "click", see: { role: "button", name: "Publish as repo" }, shot: true },
        { say: "Press **Publish as repo**.", at: { role: "button", name: "Publish as repo" }, do: "click", see: { role: "textbox", name: "Description" } },
        { say: "The first box is the name in its address. Under it, say in a sentence what the project does.", at: { role: "textbox", name: "Description" }, do: { fill: "A counter that blinks a light" } },
        { say: "Add up to five topics, with spaces between them. People can press a topic to find projects like yours.", at: { role: "textbox", name: "Topics" }, do: { fill: "counter beginner" }, shot: "after" },
        { say: "Press **Publish**. The page now has its own address, and your README is at the top.", at: { role: "button", name: "Publish", exact: true }, do: "click", see: { role: "button", name: "Edit repo" }, shot: "after" },
      ],
      trouble: [
        { q: "It says to turn on my public profile first.", a: "Repos are part of your profile. Turn on **Public profile** in **Settings**, under **Privacy**. You need to be 18 or over." },
        { q: "How do I update the code?", a: "Open the project in the Sandbox, change it, and press **Share** again. The page gets the new version." },
        { q: "How do I take it back?", a: "Press **Edit repo**, then **Unpublish**. To take it off Explore as well, untick **Listed on Explore**. Anyone who has the share link can still open it." },
      ],
    },
    {
      id: "find-a-project", title: "Find a project and make your own copy", page: "/explore", who: "learner", setup: true, words: "explore search fork copy import browse examples designs other people",
      steps: [
        { say: "Type what you're looking for. Try `counter`.", at: { role: "textbox", name: "Search designs" }, do: { fill: "counter" } },
        { say: "Press Enter.", at: { role: "textbox", name: "Search designs" }, do: { press: "Enter" }, see: { text: "matching" }, shot: "after" },
        { say: "Press a project's name to open it. You can read its code and its README without copying anything.", at: { role: "link", name: "/" }, do: "click", see: { role: "button", name: "Fork into my projects" } },
        { say: "**Fork** means make your own copy. It opens in the Sandbox in place of what's there now, so save your own work first. Then press **Fork into my projects**.", at: { role: "button", name: "Fork into my projects" }, do: "click", see: { role: "tab", name: "design.v" }, shot: true },
        { say: "It's a project of yours now. What you change here doesn't change the original.", at: { role: "tab", name: "design.v" } },
      ],
      trouble: [{ q: "Nothing matches.", a: "The search looks at titles, descriptions and names, not at the code. Try a shorter word, or press **clear** and look through **Newest**." }],
    },
    {
      id: "star-and-comment", title: "Star a project and leave a comment", page: "/explore", who: "learner", setup: true, words: "like favourite feedback discussion report repo",
      steps: [
        { say: "Open a project by pressing its name.", at: { role: "link", name: "/" }, do: "click", see: { role: "button", name: "Star" } },
        { say: "Press **Star** if you like it. The number beside it is how many people have.", at: { role: "button", name: "Star" }, do: "click", see: { role: "button", name: "Starred" }, shot: "after" },
        { say: "Comments are at the bottom of the page. Ask something, or say what you learned.", at: { role: "textbox", name: "Write a comment" }, do: { fill: "What happens when two people press at the same time?" } },
        { say: "Press **Comment**. Anyone who can see the project can read it.", at: { role: "button", name: "Comment", exact: true }, do: "click", see: { role: "button", name: "Delete", exact: true }, shot: "after" },
      ],
      trouble: [
        { q: "I can't write a comment.", a: "Comments are for people who are 18 or over. You can still star a project." },
        { q: "How do I take a comment back?", a: "Press **Delete** on it. The owner of the project can delete it too." },
        { q: "Something is offensive or copied.", a: "Press **Report** and say what's wrong. The person isn't told who reported them." },
      ],
    },
    {
      id: "follow-people", title: "Find people and follow them", page: "/search", who: "learner", setup: true, words: "friends community users follower search classmates",
      steps: [
        { say: "Type a name, or a word people might use about themselves. Try `fifo`.", at: { role: "textbox", name: "Search" }, do: { fill: "fifo" } },
        { say: "Press **Search**.", at: { role: "button", name: "Search", exact: true }, do: "click", see: { role: "heading", name: "Results for" } },
        { say: "Press **Follow** under someone whose work you want to hear about.", at: { role: "button", name: "Follow", exact: true }, do: "click", see: { role: "button", name: "Following" }, shot: true },
        { say: "Press a name to open that person's profile, with their projects and badges. To stop following them, press **Following**." },
      ],
      trouble: [
        { q: "I can't find my friend.", a: "Only people with a public profile can be found. A new profile is private, and nobody under 18 has a public one." },
        { q: "Do they know that I follow them?", a: "They get a notification. It has your name in it only while your own profile is public, and never if you're under 18." },
      ],
    },
    {
      id: "feed-and-notifications", title: "See what's new from people you follow", page: "/dashboard", who: "learner", setup: true, words: "feed following inbox activity alerts notifications bell",
      steps: [
        { say: "**Following** is near the bottom of your dashboard. It has what the people you follow have published and earned, newest first.", at: { role: "heading", name: "Following" }, shot: true },
        { say: "What people do with your own work is somewhere else. Press the tray at the top of any page. The number on it is how many are new.", at: { role: "link", name: "Notifications" }, do: "click", see: { role: "heading", name: "Notifications" }, shot: true },
        { say: "You hear when someone follows you, or stars, copies or comments on something you published. Press one to go to it.", at: { role: "heading", name: "Notifications" }, shot: true },
      ],
      trouble: [
        { q: "Following is empty.", a: "It fills up when you follow people and they publish something. See **Find people and follow them**." },
        { q: "It says Someone and not a name.", a: "That person's profile is private, or they're under 18." },
      ],
    },
    {
      id: "invite-a-friend", title: "Invite a friend", page: "/dashboard", who: "learner", words: "referral link xp bonus share join",
      steps: [
        { say: "**Invite** is at the bottom of your dashboard. You get 100 XP when someone who joined with your link solves their first problem. It counts for up to 25 people.", at: { role: "heading", name: "Invite" }, shot: true },
        { say: "Press **Copy link** and send it to your friend. The other buttons open X, LinkedIn or WhatsApp with the link in a message.", at: { role: "button", name: "Copy link" }, do: "click", shot: true },
        { say: "The line above the buttons says how many people have joined, and how many of them have solved a problem. You don't see who.", at: { text: "joined with your link" } },
      ],
      trouble: [
        { q: "My friend joined, but the number didn't change.", a: "They need to open your link and sign up in the same browser, within 30 days." },
        { q: "I don't have an invite link.", a: "Invites are for people who are 18 or over." },
      ],
    },
    {
      id: "use-a-block", title: "Add a ready-made block to your project", page: "/ip", who: "learner", setup: true, words: "ip library import reuse verified core synchroniser fifo module",
      why: "The IP library has small designs you can use inside your own. Each one passed its tests on our servers before it was published.",
      steps: [
        { say: "Type what you need. Try `pulse`.", at: { role: "textbox", name: "Search the library" }, do: { fill: "pulse" } },
        { say: "Press **Search**.", at: { role: "button", name: "Search", exact: true }, do: "click" },
        { say: "The labels say what the checks showed. Press the name to open it.", at: { role: "link", name: "pulse-sync" }, do: "click", see: { role: "combobox", name: "Project" }, shot: true },
        { say: "Choose which of your projects to add it to.", at: { role: "combobox", name: "Project" }, do: { choose: "My counter" } },
        { say: "Press **Add to project**. The next time you open that project in the Sandbox, the block has its own tab.", at: { role: "button", name: "Add to project" }, do: "click", see: { text: "Added pulse_sync__pulse_sync.v" }, shot: "after" },
        { say: "Below are its inputs and outputs, and notes on how to use it. Use the module in `design.v` as you would one of your own.", at: { role: "heading", name: "Interface" }, shot: true },
      ],
      trouble: [
        { q: "I have no project to choose.", a: "Save one in the Sandbox first. A block is added to a saved project." },
        { q: "How do I add it to code on my own computer?", a: "The command for that is under **Use it**, above the list of projects." },
      ],
    },
    {
      id: "join-a-class", title: "Join a class with a code", page: "/classes", who: "learner", setup: true, words: "teacher classroom college school assignment homework code student",
      steps: [
        { say: "Type the code your teacher gave you.", at: { role: "textbox", name: "Class code from your teacher" }, do: { fill: "GDE2K7M" }, shot: "after" },
        { say: "Press **Join**.", at: { role: "button", name: "Join", exact: true }, do: "click", see: { role: "heading", name: "Assignments" } },
        { say: "Your assignments are here, with the day each one is due. The label shows how you're doing: **Not yet**, **Solved on time**, **Solved late** or **Missing**.", at: { role: "heading", name: "Assignments" }, shot: true },
        { say: "Press a problem to open it. Solve it as usual, and it's ticked off here by itself.", at: { role: "link", name: "The First Wire" } },
      ],
      trouble: [
        { q: "What can my teacher see?", a: "Your username, and your progress on the assignments of that class." },
        { q: "No class has that code.", a: "Check it with your teacher. Codes never have the letters I and O or the digits 0 and 1, because they're easy to mix up." },
        { q: "It says I need my parent's consent.", a: "If you're under 18, a parent or guardian has to agree first. The link to send them is on your dashboard." },
        { q: "How do I leave?", a: "Press **Leave class** at the bottom of the class page." },
      ],
    },
  ],
};
export default chapter;
