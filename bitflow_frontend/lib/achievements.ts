/**
 * lib/achievements.ts — the achievement catalogue. Pure and client-safe: each achievement is a test on a stats
 * snapshot (lib/achievements-server.ts statsFor), so nothing here touches the database. Earned ones are stored in
 * UserAchievement the first time the test passes, so an achievement is never lost if the stats later change.
 * The first eight ids are the profile's original badges (lib/pixel/icons.ts BADGE_ICON keeps their art).
 * Self-check: scripts/achievements.check.ts.
 */
import type { IconName } from "@/lib/pixel/icons";

/** "Recruiter": invitees who solved a problem (lib/invites.ts re-exports this). */
export const INVITE_BADGE_AT = 3;

export interface AchievementStats {
  solved: number; solvedEasy: number; solvedMedium: number; solvedHard: number; categories: number;
  firstTry: number; submissions: number; counterexamples: number; languages: number;
  cleanLayouts: number; positiveSlack: number; bestMhz: number;
  activeStreakMax: number; dailyStreak: number; totalXp: number; beginnerAll: boolean; contested: boolean; recruited: number;
  lessons: number; labs: number; onRealBoard: number; perfectQuizzes: number;
  cardsReviewed: number; cardsMature: number;
  repos: number; starsReceived: number; forksReceived: number; followers: number; following: number; starsGiven: number; comments: number;
  checksPassed: number; ipPublished: number; storms: number; mocksFinished: number; credentials: number; certificates: number;
  leagueBest: number; promotions: number;
  coreEntries: number; coreBeatPipeline: number;
  sumoRobots: number; sumoBeatYokozuna: number;
  heistSolved: number; heistNoHint: number; heistFirstBlood: number; heistKinds: number;
}

export type Group = "Solving" | "Silicon" | "Habits" | "Learning" | "Community" | "Engineering" | "Leagues" | "Heist";

export interface Achievement {
  id: string; title: string; description: string; group: Group; icon: IconName;
  /** Hidden until earned: the description is shown as "???" so it stays a surprise. */
  hidden?: boolean;
  test: (s: AchievementStats) => boolean;
}

/** A tiered series: one achievement per threshold, ids `${base}-${n}`. */
function series(base: string, group: Group, icon: IconName, stat: keyof AchievementStats, tiers: [number, string, string][]): Achievement[] {
  return tiers.map(([n, title, description]) => ({ id: `${base}-${n}`, title, description, group, icon, test: (s) => (s[stat] as number) >= n }));
}

export const ACHIEVEMENTS: Achievement[] = [
  // The original profile badges (same ids).
  { id: "first-solve", title: "First Solve", description: "Solve your first problem", group: "Solving", icon: "chip", test: (s) => s.solved >= 1 },
  { id: "solved-10", title: "Ten Down", description: "Solve 10 problems", group: "Solving", icon: "gate", test: (s) => s.solved >= 10 },
  { id: "solved-25", title: "Quarter Century", description: "Solve 25 problems", group: "Solving", icon: "wave", test: (s) => s.solved >= 25 },
  { id: "solved-50", title: "Half Century", description: "Solve 50 problems", group: "Solving", icon: "star", test: (s) => s.solved >= 50 },
  { id: "streak-7", title: "Week Streak", description: "Be active 7 days in a row", group: "Habits", icon: "flame", test: (s) => s.activeStreakMax >= 7 },
  { id: "beginner", title: "Foundations", description: "Solve every Beginner problem", group: "Solving", icon: "led", test: (s) => s.beginnerAll },
  { id: "contest", title: "Contender", description: "Submit a solution during a contest", group: "Solving", icon: "trophy", test: (s) => s.contested },
  { id: "recruiter", title: "Recruiter", description: `Invite ${INVITE_BADGE_AT} people who go on to solve a problem`, group: "Community", icon: "star", test: (s) => s.recruited >= INVITE_BADGE_AT },

  ...series("solved", "Solving", "trophy", "solved", [[100, "Centurion", "Solve 100 problems"], [200, "Tape-out Ready", "Solve 200 problems"]]),
  ...series("hard", "Solving", "flame", "solvedHard", [[1, "Into the Deep", "Solve a Hard problem"], [10, "Hard Mode", "Solve 10 Hard problems"], [25, "Silicon Sage", "Solve 25 Hard problems"]]),
  ...series("medium", "Solving", "gate", "solvedMedium", [[10, "Steady Hand", "Solve 10 Medium problems"], [40, "Workhorse", "Solve 40 Medium problems"]]),
  ...series("breadth", "Solving", "wave", "categories", [[5, "Generalist", "Solve problems in 5 categories"], [10, "Polymath", "Solve problems in 10 categories"]]),
  ...series("first-try", "Solving", "star", "firstTry", [[5, "Clean Shot", "Solve 5 problems on the first try, with no runs before"], [25, "Sharpshooter", "Solve 25 problems on the first try"], [75, "No Notes", "Solve 75 problems on the first try"]]),
  ...series("runs", "Solving", "chip", "submissions", [[100, "Iterator", "Run or submit 100 times"], [1000, "Regression Farm", "Run or submit 1,000 times"]]),
  { id: "counterexample", title: "Counterexample Hunter", description: "Get a counterexample from a property or equivalence check, then keep going", group: "Engineering", icon: "wave", test: (s) => s.counterexamples >= 1 },
  { id: "polyglot", title: "Polyglot", description: "Pass problems in two hardware languages", group: "Solving", icon: "gate", test: (s) => s.languages >= 2 },

  // Silicon: layout and speed.
  ...series("layout", "Silicon", "chip", "cleanLayouts", [[1, "First Silicon", "Get a clean Sky130 layout of a solution"], [10, "Floorplanner", "Get clean layouts of 10 different problems"]]),
  ...series("slack", "Silicon", "led", "positiveSlack", [[1, "Timing Closure", "Close timing with positive slack"], [10, "Slack Master", "Close timing on 10 different problems"]]),
  { id: "mhz-250", title: "Quarter Gigahertz", description: "Reach 250 MHz in a speed run", group: "Silicon", icon: "flame", test: (s) => s.bestMhz >= 250 },
  { id: "mhz-500", title: "Overclocker", description: "Reach 500 MHz in a speed run", group: "Silicon", icon: "flame", hidden: true, test: (s) => s.bestMhz >= 500 },
  ...series("board", "Silicon", "led", "onRealBoard", [[1, "It Lives", "Verify a lab on a real FPGA board"], [5, "Bench Engineer", "Verify 5 labs on real boards"]]),

  // Core League (lib/core/league-server.ts).
  { id: "core-entered", title: "Green Light", description: "Enter a CPU of your own in the Core League", group: "Silicon", icon: "chip", test: (s) => s.coreEntries >= 1 },
  { id: "core-pipeline", title: "Ahead of the Pipeline", description: "Build a CPU that is faster than BitFlow's own pipeline on every program of a season put together", group: "Silicon", icon: "flame", test: (s) => s.coreBeatPipeline >= 1 },

  // Gate Sumo (lib/sumo/server.ts).
  { id: "sumo-entered", title: "Salt Thrower", description: "Enter a robot in Gate Sumo", group: "Silicon", icon: "gate", test: (s) => s.sumoRobots >= 1 },
  { id: "sumo-yokozuna", title: "Kinboshi", description: "Take more points than BitFlow's Yokozuna in a Gate Sumo match", group: "Silicon", icon: "flame", hidden: true, test: (s) => s.sumoBeatYokozuna >= 1 },

  // Habits.
  ...series("streak", "Habits", "flame", "activeStreakMax", [[30, "Month of Silicon", "Be active 30 days in a row"], [100, "Clock Domain", "Be active 100 days in a row"]]),
  ...series("daily", "Habits", "flame", "dailyStreak", [[3, "Warming Up", "Solve the daily challenge 3 days running"], [14, "Fortnight", "Solve the daily challenge 14 days running"]]),
  ...series("xp", "Habits", "star", "totalXp", [[1000, "Kilo-XP", "Earn 1,000 XP"], [10000, "Mega-XP", "Earn 10,000 XP"], [50000, "Giga-XP", "Earn 50,000 XP"]]),

  // Learning.
  ...series("lessons", "Learning", "led", "lessons", [[1, "Student", "Finish a lesson"], [10, "Studious", "Finish 10 lessons"], [40, "Scholar", "Finish 40 lessons"]]),
  ...series("labs", "Learning", "chip", "labs", [[5, "Lab Rat", "Finish 5 Board Lab lessons"]]),
  ...series("quiz", "Learning", "star", "perfectQuizzes", [[1, "Full Marks", "Score 100% on a quiz"], [10, "Top of the Class", "Score 100% on 10 quizzes"]]),
  ...series("cards", "Learning", "wave", "cardsReviewed", [[50, "Recall", "Review 50 flashcards"], [500, "Memory Cell", "Review 500 flashcards"]]),
  ...series("mature", "Learning", "gate", "cardsMature", [[25, "Non-volatile", "Keep 25 cards in long-term memory (3 weeks+)"], [100, "Read-only Memory", "Keep 100 cards in long-term memory"]]),

  // Community.
  ...series("repos", "Community", "chip", "repos", [[1, "Open Hardware", "Publish a repo"], [5, "Maintainer", "Publish 5 repos"]]),
  ...series("stars", "Community", "star", "starsReceived", [[1, "First Star", "Get a star on your work"], [25, "Constellation", "Get 25 stars on your work"]]),
  ...series("forks", "Community", "gate", "forksReceived", [[1, "Forked", "Someone forks your design"]]),
  ...series("followers", "Community", "trophy", "followers", [[5, "Signal", "Have 5 followers"], [50, "Broadcast", "Have 50 followers"]]),
  ...series("following", "Community", "wave", "following", [[5, "Networker", "Follow 5 people"]]),
  ...series("starred", "Community", "star", "starsGiven", [[10, "Curator", "Star 10 repos or IP blocks"]]),
  ...series("comments", "Community", "wave", "comments", [[10, "Reviewer", "Leave 10 comments"]]),

  // Engineering: checks, IP, sweeps, assessments.
  ...series("ci", "Engineering", "chip", "checksPassed", [[1, "Green Build", "Pass a CI check run"], [25, "Continuous", "Pass 25 CI check runs"]]),
  ...series("ip", "Engineering", "gate", "ipPublished", [[1, "IP Vendor", "Publish a verified IP block"]]),
  ...series("storm", "Engineering", "flame", "storms", [[1, "Design Space", "Run a BitStorm sweep"]]),
  ...series("mock", "Engineering", "trophy", "mocksFinished", [[1, "Interview Ready", "Finish a mock interview"], [5, "Battle Tested", "Finish 5 mock interviews"]]),
  ...series("credential", "Engineering", "star", "credentials", [[1, "Verified", "Earn a verifiable credential"], [5, "Certified", "Earn 5 verifiable credentials"]]),
  ...series("certificate", "Engineering", "trophy", "certificates", [[1, "Graduate", "Earn a track certificate"]]),

  // Leagues (lib/leagues.ts tiers: 0 Copper … 9 Graphene).
  { id: "league-promoted", title: "Promoted", description: "Move up a league", group: "Leagues", icon: "trophy", test: (s) => s.promotions >= 1 },
  { id: "league-indium", title: "Indium League", description: "Reach the Indium league", group: "Leagues", icon: "trophy", test: (s) => s.leagueBest >= 4 },
  { id: "league-tungsten", title: "Tungsten League", description: "Reach the Tungsten league", group: "Leagues", icon: "trophy", test: (s) => s.leagueBest >= 7 },
  { id: "league-graphene", title: "Graphene", description: "Reach the top league", group: "Leagues", icon: "trophy", hidden: true, test: (s) => s.leagueBest >= 9 },

  // Silicon Heist (lib/heist): hardware-security challenges.
  ...series("heist", "Heist", "chip", "heistSolved", [[1, "Ghost Hunter", "Solve a Silicon Heist challenge"], [6, "Red Team", "Solve 6 Silicon Heist challenges"], [18, "Netlist Exorcist", "Solve 18 Silicon Heist challenges"]]),
  ...series("heist-unassisted", "Heist", "star", "heistNoHint", [[1, "Unassisted", "Solve a Heist challenge without taking a hint"], [5, "Cold Read", "Solve 5 Heist challenges without hints"]]),
  { id: "heist-first-blood", title: "First Blood", description: "Be the first to solve a Heist challenge", group: "Heist", icon: "flame", test: (s) => s.heistFirstBlood >= 1 },
  { id: "heist-toolkit", title: "Full Toolkit", description: "Solve one of each Heist kind: trigger, patch, timing leak and detector", group: "Heist", icon: "gate", test: (s) => s.heistKinds >= 4 },
];

export const ACHIEVEMENT_BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));
export const GROUPS: Group[] = ["Solving", "Silicon", "Habits", "Learning", "Community", "Engineering", "Leagues", "Heist"];

/** Ids of every achievement whose test passes on these stats. */
export const earnedBy = (s: AchievementStats) => ACHIEVEMENTS.filter((a) => a.test(s)).map((a) => a.id);

/** "Rare" labels from the share of active learners who hold it. */
export function rarity(pct: number): string {
  return pct < 1 ? "Legendary" : pct < 5 ? "Epic" : pct < 15 ? "Rare" : pct < 40 ? "Uncommon" : "Common";
}
