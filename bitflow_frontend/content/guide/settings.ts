import type { Chapter } from "@/lib/guide/types";

/** Made up, for the test's own learners (e2e/guide/settings.setup.ts). People type their own. */
const OLD = "guide-test-Pass-9417", NEW = "guide-test-Pass-2806";

const chapter: Chapter = {
  slug: "settings",
  title: "Settings and privacy",
  about: "Make BitFlow yours, decide who sees what, and keep your account safe.",
  tasks: [
    {
      id: "theme", title: "Change how the site looks", page: "/settings/appearance", who: "learner", words: "dark light mode theme accent colour color paper contrast appearance",
      steps: [
        { say: "Every box is a small picture of a theme. Press **Light**. The whole site changes at once.", at: { role: "radio", name: "Light" }, do: "click", see: { role: "radio", name: "Light On" }, shot: "after" },
        { say: "**Device** follows your computer or phone: dark when the device is dark, light when it's light.", at: { role: "radio", name: "Device" } },
        { say: "**Accent** is the colour of links and buttons. Try **Cyan**, the third circle.", at: { role: "radio", name: "Cyan" }, do: "click", shot: "after", wide: 1040 },
        { say: "There's nothing to save. It's kept with your account, so the site looks the same on other devices you sign in on.", at: { role: "heading", name: "Theme" } },
      ],
      trouble: [
        { q: "I can't press the accent colours.", a: "Some themes, such as Blueprint and Nord, bring their own accent. Pick **Dark**, **Light**, **Device** or **Paper** to choose one yourself." },
        { q: "The code editor didn't change.", a: "It has its own theme. You'll find it under **Editor** in the list of settings." },
      ],
    },
    {
      id: "find-a-setting", title: "Find any setting", page: "/settings/profile", who: "learner", words: "search settings where preferences options",
      steps: [
        { say: "Type what you want to change in **Find a setting**. Try `password`.", at: { role: "combobox", name: "Find a setting" }, do: { fill: "password" }, see: { text: "Change password" }, shot: "after" },
        { say: "Press Enter to go to the first one, or use the arrow keys to pick another.", at: { role: "combobox", name: "Find a setting" }, do: { press: "Enter" }, see: { role: "textbox", name: "Current password" }, shot: "after" },
        { say: "Or use the list. Settings are in seven parts, from **Profile** to **Your data**.", at: { role: "link", name: "07 Your data" }, do: "click", see: { role: "button", name: "Download my data" }, shot: true },
      ],
    },
    {
      id: "emails", title: "Choose your emails and notifications", page: "/settings/notifications", who: "learner", words: "email digest unsubscribe reminder streak push alerts spam stop",
      steps: [
        { say: "Your address is under **Email**. We first send one link to it, and nothing else until you've opened that link. If you can't find it, press **Resend** here.", at: { role: "heading", name: "Email" } },
        { say: "Once the address is confirmed, there are three switches. **Weekly digest** has the people you follow, your streak, and new problems and contests. It's on until you turn it off." },
        { say: "**Daily summary** has stars, follows, forks and comments, and comes only on days when there are any. **Streak reminder** comes on days when your daily-challenge streak would end. Both are off until you turn them on." },
        { say: "**On this device** is for notifications from your browser: streak reminders, league results and contest starts. When you turn it on, the browser asks if you agree. If you can't turn it on, the line beside it says why.", at: { role: "switch", name: "Notifications on this device" }, do: "click", untested: "The browser asks for permission, and test runs have nothing to send notifications with." },
      ],
      trouble: [
        { q: "How do I stop all emails?", a: "Turn off all three switches, or press **Remove my address**. The **Unsubscribe** link in an email works too, without signing in." },
        { q: "I turned device notifications on, but my phone gets none.", a: "The switch is for one device. Open this page on your phone and turn it on there too." },
      ],
    },
    {
      id: "public-or-private", title: "Make your profile public or private", page: "/settings/privacy", who: "learner", words: "hide visible google search engines index who can see visibility",
      why: "A new profile is private: only you can see it. Make it public to show your work, or to publish a project.",
      steps: [
        { say: "Turn on **Public profile**. Now anyone with the link can see it.", at: { role: "switch", name: "Public profile" }, do: "click", see: { role: "switch", name: "Search engines" }, shot: true, wide: 1040 },
        { say: "Turn off **Search engines** to ask Google, Bing and others not to list it. People with the link can still open it.", at: { role: "switch", name: "Search engines" }, do: "click", shot: "after", wide: 1040 },
        { say: "**Who sees what** lists the parts of your profile, and who can see each one when it's public and when it's private.", at: { role: "heading", name: "Who sees what" } },
        { say: "To make it private again, turn off **Public profile**. Other people now get a \"not found\" page.", at: { role: "switch", name: "Public profile" }, do: "click", see: { text: "Only you can see your profile" }, shot: "after" },
      ],
      trouble: [
        { q: "My profile is private. Why is my name on the leaderboard?", a: "If you're 18 or over, public boards such as the leaderboard show your username, whether your profile is public or private. While it's private, your name there isn't a link." },
        { q: "It's still in Google.", a: "Search engines look at a page again when they choose to, so it can take a while to go." },
      ],
    },
    {
      id: "change-password", title: "Change your password", page: "/settings/account", who: "learner", setup: true, words: "security new password sign out devices",
      steps: [
        { say: "Type the password you use now.", at: { role: "textbox", name: "Current password" }, do: { fill: OLD } },
        { say: "Type a new one, with 8 characters or more. Use one you don't have anywhere else.", at: { role: "textbox", name: "New password", exact: true }, do: { fill: NEW } },
        { say: "Type the new one again.", at: { role: "textbox", name: "Repeat new password" }, do: { fill: NEW }, shot: "after", wide: 1040 },
        { say: "Press **Change password**. You stay signed in here, and your other devices are signed out.", at: { role: "button", name: "Change password" }, do: "click", see: { text: "Password changed. Other devices were signed out." }, shot: "after" },
      ],
      trouble: [
        { q: "I don't know my current password.", a: "If you saved a recovery code, you can set a new password with it. See **Get back in with your recovery code**." },
        { q: "There's no password form.", a: "You made your account with Google or GitHub, so it has no password." },
      ],
    },
    {
      id: "recovery-code", title: "Save a recovery code", page: "/settings/account", who: "learner", setup: true, words: "backup code forgot password lost locked out reset",
      why: "If you forget your password, this code is how you set a new one. We can't do it by email, so make the code before you need it.",
      steps: [
        { say: "Under **Recovery code**, type your password. This stops someone who borrows your computer from making a code.", at: { role: "textbox", name: "Confirm your password" }, do: { fill: OLD } },
        { say: "Press **Make a recovery code**.", at: { role: "button", name: "Make a recovery code" }, do: "click", see: { role: "dialog", name: "Your recovery code" }, shot: true },
        { say: "Copy the code and keep it somewhere safe, such as a password manager. It's shown only this once.", at: { role: "button", name: "Copy" } },
        { say: "Press **I've saved it**.", at: { role: "button", name: "I've saved it" }, do: "click" },
        { say: "This button now makes a new code. When you do that, the old one stops working.", at: { role: "button", name: "Make a new recovery code" }, shot: true },
      ],
      trouble: [{ q: "I lost the code.", a: "While you can still sign in, you can make a new one here." }],
    },
    {
      id: "forgot-password", title: "Get back in with your recovery code", page: "/login", who: "visitor", setup: true, words: "forgot password reset locked out can't sign in lost",
      steps: [
        { say: "On the sign-in page, press **Forgot password?**", at: { role: "link", name: "Forgot password?" }, do: "click", see: { role: "heading", name: "Reset your password" }, shot: true },
        { say: "Type your username.", at: { role: "textbox", name: "Username" }, do: { fill: "guide_forgot" } },
        { say: "Type your recovery code. Capital letters and dashes don't matter.", at: { role: "textbox", name: "Recovery code" }, do: { fill: "gude test code abcd" } },
        { say: "Choose a new password.", at: { role: "textbox", name: "New password", exact: true }, do: { fill: NEW } },
        { say: "Type it again.", at: { role: "textbox", name: "Repeat new password" }, do: { fill: NEW } },
        { say: "Press **Set new password**. You're signed out everywhere, and can sign in with the new password.", at: { role: "button", name: "Set new password" }, do: "click", see: { text: "Your password has been changed" }, shot: "after" },
        { say: "Each code works once. After you've signed in, make a new one in **Settings**, under **Account and security**.", at: { role: "link", name: "Sign in", exact: true } },
      ],
      trouble: [
        { q: "I have no recovery code.", a: "If you connected Google or GitHub to your account, sign in with that. If you didn't, write to us from the **Contact** page." },
        { q: "It says there were too many attempts.", a: "Wait 15 minutes and try again. This stops people from guessing codes." },
      ],
    },
    {
      id: "connect-google-or-github", title: "Sign in with Google or GitHub", page: "/settings/account", who: "learner", words: "oauth connect link account login single sign on",
      why: "Connect one of them, and you can sign in without typing a password.",
      steps: [
        { say: "This page has your ways to sign in. **Connected accounts** is at the top of it, above your password.", at: { role: "heading", name: "Account and security" } },
        { say: "Press **Connect** beside **Google** or **GitHub**, and sign in there. You come back to this page." },
        { say: "From then on, you can use its button on the sign-in page. Your password still works too." },
        { say: "We keep only your account ID there, not your email address or the name you use. Press **Disconnect** to undo it." },
      ],
      trouble: [
        { q: "I can't see Connected accounts.", a: "It's there only while signing in with Google or GitHub is switched on for the whole site." },
        { q: "It says the account is already connected to a different BitFlow user.", a: "One Google or GitHub account goes with one BitFlow account. Sign in with it to see which one that is." },
        { q: "I can't press Disconnect.", a: "It's your only way to sign in, so it has to stay." },
      ],
    },
    {
      id: "download-data", title: "Download your data", page: "/settings/data", who: "learner", words: "export copy json backup dpdp privacy rights",
      steps: [
        { say: "Press **Download my data**. You get one file, in a format called JSON. Any text editor can open it.", at: { role: "button", name: "Download my data" }, do: "click", see: { text: "Downloaded." }, shot: "after" },
        { say: "Your progress, submissions, projects and their history, share links, certificates and comments are in it. Your password isn't.", at: { role: "heading", name: "Download your data" } },
        { say: "Further down you can see when you agreed to the privacy notice, and which version.", at: { text: "Privacy notice accepted" }, shot: true },
        { say: "If your month or year of birth is wrong, or you have a question about your data, use the **grievance form**.", at: { role: "link", name: "grievance form" } },
      ],
      trouble: [{ q: "It says to try again later.", a: "You can download your data 3 times an hour." }],
    },
    {
      id: "under-18", title: "Use BitFlow when you're under 18", page: "/dashboard", who: "learner", setup: true, words: "minor child parent guardian consent age school student",
      why: "India's data protection law says a parent or guardian must agree first when someone is under 18.",
      steps: [
        { say: "Until they agree, this box is at the top of your dashboard. You can practise, and your progress is saved.", at: { role: "heading", name: "A parent or guardian needs to agree" }, shot: true },
        { say: "Press **Get the parent link**.", at: { role: "button", name: "Get the parent link" }, do: "click", see: { role: "button", name: "Copy", exact: true } },
        { say: "Copy the link and send it to them. It works for 7 days.", at: { role: "button", name: "Copy", exact: true } },
        { say: "They open it on their own phone or computer, read what we keep, and agree. They don't need an account. They also choose whether you may use the AI tutor." },
        { say: "After that you can join a class. Some things stay different until you're 18. You can't have a public profile, post comments or take a verified assessment. On public boards, other people see \"Student\" and a short code instead of your username." },
      ],
      trouble: [
        { q: "The link has stopped working.", a: "It's older than 7 days, or you made a newer one, which turns the old one off. Press **Get the parent link** again." },
        { q: "Can they change their mind?", a: "Yes, with the same link. They can change the AI choice, or take back their consent. Taking it back deletes your account." },
        { q: "I typed the wrong year of birth.", a: "You can't change it yourself. Ask us with the **grievance form**, in **Settings** under **Your data**." },
      ],
    },
    {
      id: "delete-account", title: "Delete your account", page: "/settings/data", who: "learner", words: "remove close cancel erase leave account",
      steps: [
        { say: "If you want a copy of your work, press **Download my data** first. A deleted account can't be brought back.", at: { role: "button", name: "Download my data" } },
        { say: "Press **Delete my account…** at the bottom of the page. Nothing is deleted yet.", at: { role: "button", name: "Delete my account" }, do: "click", see: { role: "textbox", name: "Your password" } },
        { say: "Read what goes: your progress, XP, submissions, projects, share links, certificates and comments, and any class you teach.", at: { text: "This deletes your account" }, shot: true },
        { say: "Type your password.", at: { role: "textbox", name: "Your password" }, do: { fill: OLD } },
        { say: "Type `delete`.", at: { role: "textbox", name: "to confirm" }, do: { fill: "delete" } },
        { say: "Hold the red button down until it fills up. If you let go early, nothing happens. Your account is deleted straight away.", at: { role: "button", name: "Hold to delete your account for good" }, do: "click", untested: "It would delete the account.", shot: true, wide: 1040 },
      ],
      trouble: [{ q: "I only want less of BitFlow.", a: "You can turn off emails and make your profile private instead, and come back when you like." }],
    },
  ],
};
export default chapter;
