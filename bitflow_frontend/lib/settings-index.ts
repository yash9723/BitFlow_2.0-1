/**
 * lib/settings-index.ts — the sections of /settings (app/settings) and a small index of the settings in them, for the
 * "Find a setting" box and the command palette. Anchors are the ids of SettingsGroup / SettingRow in each section.
 * Self-check: scripts/prefs.check.ts (every entry names a section, every section has an entry).
 */

export const SETTINGS_SECTIONS = [
  { id: "profile", label: "Profile", intro: "Your face, how your profile looks, and what it says about you." },
  { id: "appearance", label: "Appearance", intro: "The site theme and accent, on every device you sign in on." },
  { id: "editor", label: "Editor", intro: "The code editor and the Sandbox. Changes apply at once." },
  { id: "notifications", label: "Notifications", intro: "What BitFlow may send to your email and this device." },
  { id: "privacy", label: "Privacy", intro: "Who can see your profile, and whether search engines list it." },
  { id: "account", label: "Account and security", intro: "Sign-in methods, your password and your recovery code." },
  { id: "data", label: "Your data", intro: "Download what we keep, your consent record, and deleting your account." },
] as const;

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]["id"];
export const isSettingsSection = (s: string): s is SettingsSectionId => SETTINGS_SECTIONS.some((x) => x.id === s);

export interface SettingEntry { label: string; section: SettingsSectionId; anchor: string; keywords?: string }

export const SETTINGS_INDEX: SettingEntry[] = [
  { label: "Avatar", section: "profile", anchor: "face", keywords: "pixel drawing picture frames animate" },
  { label: "Profile photo", section: "profile", anchor: "face", keywords: "picture image upload" },
  { label: "Banner, accent and status", section: "profile", anchor: "look", keywords: "readme colour color header" },
  { label: "Bio and links", section: "profile", anchor: "about", keywords: "about github linkedin website pinned pins" },
  { label: "Site theme", section: "appearance", anchor: "theme", keywords: "dark light mode paper blueprint crt nord midnight contrast colour" },
  { label: "Accent colour", section: "appearance", anchor: "theme", keywords: "color green amber cyan magenta" },
  { label: "Dashboard layout", section: "appearance", anchor: "dashboard", keywords: "sections order hide" },
  { label: "Editor theme and font", section: "editor", anchor: "editor", keywords: "monaco font size ligatures tab minimap word wrap line numbers cursor" },
  { label: "Sandbox", section: "editor", anchor: "sandbox", keywords: "waveform colour ai panel" },
  { label: "Email address", section: "notifications", anchor: "email", keywords: "confirm address" },
  { label: "Weekly digest and reminders", section: "notifications", anchor: "email", keywords: "daily summary streak unsubscribe" },
  { label: "Notifications on this device", section: "notifications", anchor: "push", keywords: "push browser phone alerts streak league contest" },
  { label: "Weekly leagues", section: "privacy", anchor: "leagues", keywords: "league rank leave opt out tier" },
  { label: "Public profile", section: "privacy", anchor: "visibility", keywords: "private share link visible" },
  { label: "Search engines", section: "privacy", anchor: "visibility", keywords: "google bing index" },
  { label: "Who sees what", section: "privacy", anchor: "who", keywords: "visitors public private" },
  { label: "Connected accounts", section: "account", anchor: "connected", keywords: "google github sign in oauth" },
  { label: "Change password", section: "account", anchor: "password", keywords: "security" },
  { label: "Recovery code", section: "account", anchor: "recovery", keywords: "forgot reset" },
  { label: "Download my data", section: "data", anchor: "export", keywords: "export json" },
  { label: "Consent and nominee", section: "data", anchor: "rights", keywords: "privacy grievance guardian parent" },
  { label: "Delete my account", section: "data", anchor: "delete", keywords: "remove close" },
];

/** Index entries matching every word of `q` (label or keywords), label matches first. */
export function findSettings(q: string, limit = 6): SettingEntry[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const hay = (e: SettingEntry) => `${e.label} ${e.keywords ?? ""} ${e.section}`.toLowerCase();
  return SETTINGS_INDEX
    .filter((e) => words.every((w) => hay(e).includes(w)))
    .sort((a, b) => Number(b.label.toLowerCase().includes(words[0])) - Number(a.label.toLowerCase().includes(words[0])))
    .slice(0, limit);
}

export const settingHref = (e: Pick<SettingEntry, "section" | "anchor">) => `/settings/${e.section}#${e.anchor}`;
