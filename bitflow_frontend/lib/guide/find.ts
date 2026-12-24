import type { Target } from "@/lib/guide/types";

/**
 * The first thing on the page that `target` describes, by role and name, as the browser tests (Playwright's getByRole) look for it.
 * Everything it needs is inside it: e2e/guide.spec.ts runs this very function in the page and checks that both find the same thing.
 */
export function findTarget(target: Target): HTMLElement | null {
  const roles: Record<string, string> = {
    button: "button, [role=button], input[type=submit], input[type=button], summary", link: "a[href], [role=link]", textbox: "input:not([type]), input[type=text], input[type=email], input[type=password], textarea, [role=textbox]", searchbox: "input[type=search], [role=searchbox]", spinbutton: "input[type=number], [role=spinbutton]", slider: "input[type=range], [role=slider]",
    combobox: "select, [role=combobox]", tab: "[role=tab]", heading: "h1, h2, h3, h4, h5, h6, [role=heading]", switch: "[role=switch]", checkbox: "input[type=checkbox], [role=checkbox]", radio: "input[type=radio], [role=radio]", menuitem: "[role=menuitem]", dialog: "dialog, [role=dialog]", img: "img, [role=img]", region: "section[aria-label], section[aria-labelledby], [role=region]",
  };
  const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim(), low = (s: string) => clean(s).toLowerCase();
  const shown = (e: Element) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== "hidden" && !e.closest("[aria-hidden=true], [data-guide-tour]"); };
  if ("text" in target) {
    const want = low(target.text), hits = [...document.body.querySelectorAll<HTMLElement>("*")].filter((e) => !["SCRIPT", "STYLE"].includes(e.tagName) && (target.exact ? clean(e.textContent) === clean(target.text) : low(e.textContent ?? "").includes(want)) && shown(e));
    return hits.find((e) => ![...e.children].some((c) => hits.includes(c as HTMLElement))) ?? null;      // the innermost
  }
  const named = (e: HTMLElement) => {
    const by = e.getAttribute("aria-labelledby");
    if (by) return clean(by.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? "").join(" "));
    const own = clean(e.getAttribute("aria-label")); if (own) return own;
    const labels = (e as HTMLInputElement).labels; if (labels?.length) return clean([...labels].map((l) => l.textContent).join(" "));
    if (e.tagName === "IMG") return clean((e as HTMLImageElement).alt);
    const inner = /^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) ? "" : clean(e.innerText || e.textContent);
    return inner || clean(e.title) || clean(e.getAttribute("placeholder"));
  };
  const want = target.exact ? clean(target.name) : low(target.name);
  return [...document.querySelectorAll<HTMLElement>(roles[target.role])].find((e) => (e.getAttribute("role") ?? target.role) === target.role && shown(e) && (target.exact ? named(e) === want : low(named(e)).includes(want))) ?? null;
}
