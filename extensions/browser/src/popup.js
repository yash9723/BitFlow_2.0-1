// popup.js — the toolbar popup: sign in with a personal access token (learn scope), then today's streak, daily
// challenge, flashcards due and league, each linking to the site. The token stays in this browser's extension storage.
import { client } from "./api.mjs";

const ORIGIN = globalThis.BITFLOW_ORIGIN;
const TOKEN = /^bf_[A-Za-z0-9_-]{43}$/;
const view = document.getElementById("view");

const h = (tag, props = {}, ...kids) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids.filter((k) => k != null && k !== false));
  return el;
};
const link = (path, text) => h("a", { href: ORIGIN + path, target: "_blank", rel: "noopener", textContent: text });
const signOut = () => h("button", { type: "button", className: "quiet", textContent: "Sign out",
  onclick: async () => { await chrome.storage.local.remove("token"); render(); } });

function signIn() {
  const input = h("input", { type: "password", id: "token", placeholder: "bf_…", autocomplete: "off", spellcheck: false });
  const error = h("p", { role: "alert", className: "warn" });
  const form = h("form", {},
    h("p", { textContent: "See your streak, daily challenge and flashcards here. Make a token with the " }, h("b", { textContent: "learn" }), " scope, then paste it below."),
    h("p", {}, link("/tokens", "Make a token ↗")),
    h("label", { htmlFor: "token", textContent: "Personal access token" }), input, error,
    h("button", { type: "submit", textContent: "Sign in" }));
  form.onsubmit = async (e) => {
    e.preventDefault();
    const value = input.value.trim();
    if (!TOKEN.test(value)) { error.textContent = "That isn't a BitFlow token: they start with bf_ and are 46 characters long."; return; }
    await chrome.storage.local.set({ token: value });
    render();
  };
  return form;
}

function today(t) {
  const d = t.daily;
  return h("div", {},
    h("p", { className: "streak" }, h("span", { className: "big", textContent: String(d.streak) }), ` day${d.streak === 1 ? "" : "s"} streak`),
    h("ul", {},
      d.problem && h("li", {}, link(`/problems/${encodeURIComponent(d.problem.slug)}`, `Daily: ${d.problem.title}`),
        h("span", { className: "dim", textContent: d.claimedToday ? " · done" : ` · +${d.bonusXp} XP` })),
      h("li", {}, link("/review", `Flashcards due: ${t.dueCards ?? 0}`)),
      t.league && h("li", {}, link("/leagues", `${t.league.tierName} league: #${t.league.rank} of ${t.league.of}`))),
    signOut());
}

async function render() {
  const { token } = await chrome.storage.local.get("token");
  if (!token) return view.replaceChildren(signIn());
  view.replaceChildren(h("p", { className: "dim", textContent: "Loading…" }));
  try {
    view.replaceChildren(today(await client({ origin: ORIGIN, token, userAgent: "bitflow-browser" }).today()));
  } catch (e) {
    view.replaceChildren(h("p", { role: "alert", className: "warn", textContent: e.message }), signOut());
  }
}

render();
