import type { Chapter } from "@/lib/guide/types";

const chapter: Chapter = {
  slug: "xp",
  title: "XP, streaks and leagues",
  about: "What earns points, how to keep a streak alive, and how the weekly leagues work.",
  tasks: [
    {
      id: "earn-xp", title: "See what earns XP", page: "/problems", who: "learner", setup: true, words: "points level title how much worth experience",
      why: "XP are points for finishing things. They set your level, and your place in the league and on the leaderboard.",
      steps: [
        { say: "Every problem says what it's worth. **The First Wire** is worth 20 XP. You get it the first time your answer is accepted, and only that once.", at: { text: "20 XP" }, shot: true, wide: 1200 },
        { say: "The daily challenge adds 50 XP on top. The Wave of the Day is worth 20, an Academy topic 15, a Board Lab lesson 20, and a Studio challenge 15 to 40." },
        { say: "Small things count too. Each flashcard you review is 1 XP, up to 30 a day, and the daily quests are 20 to 60 each." },
        { say: "Pressing **Run** earns nothing, and neither does solving a problem you've solved before. A wrong answer never takes XP away." },
        { say: "Your level is at the top of every page. Press it to open your profile, where you can see your total.", at: { role: "link", name: "your profile" }, do: "click", see: { role: "region", name: "Key specifications" }, shot: "after" },
        { say: "Level 2 starts at 100 XP. After that, each level needs 100 more than the one before. There are titles as well: **Builder** from 1,000 XP, **Engineer** from 3,000 and **Architect** from 7,000." },
      ],
      trouble: [{ q: "Do I get XP for inviting someone?", a: "Yes, 100 XP when they solve their first problem, for up to 25 people. You have to be 18 or over to invite." }],
    },
    {
      id: "streak", title: "Keep a streak, and what a freeze does", page: "/dashboard", who: "learner", setup: true, words: "daily challenge days in a row missed lost flame reminder",
      steps: [
        { say: "The **Daily challenge** is on your dashboard: one problem a day, the same for everyone. Solve it on its own day and your streak grows by one.", at: { text: "Daily challenge", exact: true }, shot: true },
        { say: "Under the title is your streak, the number of days in a row you've done it.", at: { text: "today to" } },
        { say: "A **streak freeze** covers a day you miss. When you have one, it says so here. There's nothing to press: it's used by itself, one for each missed day.", at: { text: "streak freeze" }, shot: true },
        { say: "You earn a freeze each time your streak reaches another 7 days, and you can hold two. If you miss more days than you have freezes, your streak starts again from 1." },
        { say: "A day ends at 00:00 UTC. That's 05:30 in the morning in India." },
        { say: "Press **Solve it** to open today's problem. The day counts as soon as **Submit** is accepted.", at: { role: "link", name: "Solve it" }, do: "click", see: { role: "button", name: "Submit" } },
      ],
      trouble: [
        { q: "I solved a problem, but my streak didn't grow.", a: "Only the daily challenge counts for the streak, not other problems." },
        { q: "Can I get a reminder?", a: "Yes. In **Settings**, under **Notifications**, turn on notifications for this device." },
      ],
    },
    {
      id: "quests", title: "Claim your daily quests", page: "/dashboard", who: "learner", setup: true, words: "claim xp goals today three bonus",
      why: "Quests give you extra XP for things you might be doing anyway.",
      steps: [
        { say: "**Quests** are three small goals for the day, the same for everyone. Each one shows how far you are and what it's worth.", at: { text: "today ~ quests" }, shot: true },
        { say: "When you've finished one, a **Claim** button appears beside it. Press it to get the XP.", at: { role: "button", name: "Claim +" }, do: "click", see: { text: "1/3 claimed" }, shot: "after" },
        { say: "Claim it the same day. At 00:00 UTC there are three new quests, and a finished one you didn't claim is gone." },
      ],
      trouble: [{ q: "I did it, but the quest didn't count it.", a: "Quests count what earned you XP today. Solving a problem for the second time earns nothing, so it doesn't count." }],
    },
    {
      id: "leagues", title: "Understand weekly leagues", page: "/leagues", who: "learner", setup: true, words: "league tier promotion demotion copper silicon graphene standings week cohort",
      why: "A league is a small group of learners who compare the XP they earn in one week. A small group is easier to climb than a list of everyone.",
      steps: [
        { say: "You join by earning XP. The first XP you earn in a week puts you in a league of up to 30 people, all from the same tier.", at: { role: "heading", name: "league" }, shot: true, wide: 1100 },
        { say: "There are ten tiers. Everyone starts in **Copper**, and the top one is **Graphene**.", at: { text: "Graphene", exact: true }, shot: true, wide: 1200 },
        { say: "**Standings** counts only this week's XP, so everyone starts from zero on Monday.", at: { role: "heading", name: "Standings" } },
        { say: "The people above the green line move up a tier when the week ends. In a full league of 30, the top 7 go up and the last 5 go down. In a smaller league, fewer do. Nobody goes down from Copper.", at: { text: "up to" }, shot: true, wide: 1100 },
        { say: "The week ends on Monday at 00:00 UTC, which is 05:30 in the morning in India. After that, this page shows how you did, and you get a notification." },
        { say: "Other people in your league see your username only if your profile is public and you're 18 or over. If not, they see **a learner**." },
      ],
      trouble: [
        { q: "I don't see any standings.", a: "You haven't earned XP this week yet. Solve a problem or review a flashcard, then open the page again." },
        { q: "Someone has the same XP as me, but is above me.", a: "They joined the league before you did. That decides it when two people are level." },
      ],
    },
    {
      id: "leaderboard", title: "Read the leaderboard", page: "/leaderboard", who: "learner", setup: true, words: "ranking rank place top all time this week arrows",
      steps: [
        { say: "**This week** ranks learners by the XP they've earned since Monday. It starts again every Monday at 00:00 UTC.", at: { role: "button", name: "This week" }, shot: true, wide: 1200 },
        { say: "Press **All time** to rank by all the XP people have ever earned.", at: { role: "button", name: "All time" }, do: "click", see: { text: "All the XP you've ever earned" } },
        { say: "Your line says **(you)**. The list shows the first 50. If you're further down, a bar at the bottom tells you your place.", at: { text: "(you)" }, shot: true, wide: 1200 },
        { say: "A small arrow with a number says how many places someone has gone up or down since the day began, at 00:00 UTC. **new** means they weren't on the list before today." },
        { say: "Press a name to see that person's profile. If you can't press it, their profile isn't public." },
      ],
      trouble: [
        { q: "Can people see my username here?", a: "If you're 18 or over, yes, even when your profile is private. If you're under 18, other people see **Student** and four characters." },
        { q: "My XP for inviting people is missing.", a: "It counts in **All time**, but not in **This week**." },
      ],
    },
    {
      id: "achievements", title: "Find your achievements, and what to aim for next", page: "/profile", who: "learner", setup: true, words: "badges badge rarity rare hidden trophy unlock",
      steps: [
        { say: "Your badges are at the end of your profile. The ones you've earned come first, then a few to aim for.", at: { role: "heading", name: "Badges" }, shot: true, wide: 1200 },
        { say: "Open the whole list.", at: { role: "link", name: "achievements →" }, do: "click", see: { role: "heading", name: "Achievements", exact: true } },
        { say: "The line at the top says how many you hold.", at: { text: "You hold" }, shot: true },
        { say: "The green ones are yours. The ones with a dashed edge aren't yet, and each says what it takes. They're sorted into groups, such as **Habits**.", at: { role: "region", name: "Habits" }, shot: true },
        { say: "Some only say **Hidden**. You find out what they are when you earn them." },
        { say: "The percentage tells you how rare each one is. Of all the people with at least one achievement, it's the share who have this one." },
      ],
      trouble: [{ q: "I've done it, but it's still dashed.", a: "New ones are added when you open your dashboard. If it isn't there, wait five minutes, open the dashboard again, and come back." }],
    },
    {
      id: "leave-leagues", title: "Leave the weekly leagues", page: "/settings/privacy", who: "learner", words: "opt out turn off hide compete stop quit",
      why: "Leagues are optional. If you'd rather not be compared with other people every week, turn them off.",
      steps: [
        { say: "Leagues are in **Settings**, under **Privacy**.", at: { role: "heading", name: "Leagues" } },
        { say: "Turn off **Weekly leagues**. You're off this week's board straight away.", at: { role: "switch", name: "Weekly leagues" }, do: "click", see: { text: "You're not in any league" }, shot: "after" },
        { say: "Your XP, level, streak and quests stay as they are. You still earn XP the same way." },
        { say: "If you change your mind, turn it on again. You'll join a league in the tier you left, once you've earned XP that week.", at: { role: "switch", name: "Weekly leagues" }, do: "click", see: { text: "Your weekly XP and rank are shown" } },
      ],
      trouble: [{ q: "Does this take me off the leaderboard too?", a: "No. The leaderboard is a different page, and there's no switch for it." }],
    },
  ],
};
export default chapter;
