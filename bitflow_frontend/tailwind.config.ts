import type { Config } from "tailwindcss";

/** A theme colour (app/globals.css) that still takes Tailwind's opacity modifier: bg-void/80. */
const v = (name: string) => `rgb(var(--bf-${name}) / <alpha-value>)`;

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./hooks/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      // ── Color palette — industrial phosphor terminal ─────────────────────
      // Each colour is a CSS variable set by the site theme (app/globals.css): dark + phosphor is the original
      // look (void #07080a … bright #e8eaf6, phosphor #00e87a); light and the other accents swap the values.
      colors: {
        // Backgrounds (darkest → lightest in dark; the reverse in light)
        void:    v("void"),      // page bg
        pit:     v("pit"),       // panel bg
        shaft:   v("shaft"),     // editor bg
        surface: v("surface"),   // raised elements (toolbar, tab bar)
        rim:     v("rim"),       // borders
        muted:   v("muted"),     // disabled / inactive borders

        // Text (dim is ≥4.5:1 on every bg up to surface, in both themes)
        dim:     v("dim"),       // placeholder, tertiary text
        ghost:   v("ghost"),     // secondary labels
        pale:    v("pale"),      // body text
        bright:  v("bright"),    // primary text / headings

        // The accent (phosphor green unless the reader picks amber, cyan or magenta)
        phosphor: {
          DEFAULT: v("phosphor"),
          dim:     v("phosphor-dim"),
          glow:    v("phosphor-glow"),
          faint:   v("phosphor-faint"),
        },

        // Status colours
        danger:  v("danger"),
        warn:    v("warn"),
        info:    v("info"),
      },

      // ── Typography ───────────────────────────────────────────────────────
      // The type scale of the landing, sign-in and dashboard pages. Reading text (Inter) has five steps and
      // three headings, each with its own line height, tracking and weight, so a size is one class.
      // The pixel face (Jersey 10) is drawn on a grid of 56/3 font pixels to the em: it is only sharp at
      // sizes where one font pixel is a whole number of screen pixels, which is what pixel-2 … pixel-6 are.
      fontSize: {
        caption:      ["12px", { lineHeight: "16px", letterSpacing: "0.01em" }],
        small:        ["13px", { lineHeight: "20px" }],
        body:         ["15px", { lineHeight: "24px" }],
        lead:         ["17px", { lineHeight: "28px" }],
        subhead:      ["18px", { lineHeight: "26px", letterSpacing: "-0.01em", fontWeight: "500" }],
        "heading-sm": ["26px", { lineHeight: "32px", letterSpacing: "-0.015em", fontWeight: "600" }],
        heading:      ["32px", { lineHeight: "38px", letterSpacing: "-0.02em", fontWeight: "600" }],
        headline:     ["40px", { lineHeight: "44px", letterSpacing: "-0.025em", fontWeight: "600" }],
        "pixel-2":    ["37.333px", { lineHeight: "0.857", fontWeight: "400" }],
        "pixel-3":    ["56px",     { lineHeight: "0.857", fontWeight: "400" }],
        "pixel-4":    ["74.667px", { lineHeight: "0.857", fontWeight: "400" }],
        "pixel-6":    ["112px",    { lineHeight: "0.857", fontWeight: "400" }],
      },
      fontFamily: {
        // Inter at its normal weight, for reading text (font-display and font-serif are bold by a rule in globals.css)
        ui:      ["var(--font-ui)", "sans-serif"],
        // Blocky pixel lettering for the pixel UI (components/pixel)
        pixel:   ["var(--font-pixel)", "Pixel stand-in", "monospace"],
        // Departure Mono: pixel monospace for terminal-style output, labels and the receipt
        term:    ["var(--font-term)", "monospace"],
        // Headings, branding, body copy — Inter, site-wide
        display: ["var(--font-display)", "sans-serif"],
        // Legacy class name used for big headings across pages — also Inter now
        serif:   ["var(--font-display)", "sans-serif"],
        // ONLY for genuinely-code contexts: terminal output, compiler logs,
        // waveform labels — real monospace alignment matters here.
        mono:    ["var(--font-mono)", "monospace"],
      },

      // ── Animations ───────────────────────────────────────────────────────
      keyframes: {
        // Cursor blink in terminal
        blink: {
          "0%, 100%": { opacity: "1" },
          "50%":      { opacity: "0" },
        },
        // Subtle pulse for the run button while simulating
        pulse_soft: {
          "0%, 100%": { opacity: "1" },
          "50%":      { opacity: "0.6" },
        },
        // Slide-up for terminal lines appearing
        slide_up: {
          from: { opacity: "0", transform: "translateY(4px)" },
          to:   { opacity: "1", transform: "translateY(0)" },
        },
        // Glow throb for status dot
        glow: {
          "0%, 100%": { boxShadow: "0 0 4px 1px rgb(var(--bf-phosphor) / 0.4)" },
          "50%":      { boxShadow: "0 0 10px 3px rgb(var(--bf-phosphor) / 0.8)" },
        },
        // Floating up and down for the 3D chip
        float: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%":      { transform: "translateY(-15px)" },
        },
        // Signal pulse travelling along a PCB trace (stroke-dashoffset)
        dash: {
          to: { strokeDashoffset: "0" },
        },
        // Section reveal on load — content settles up into place
        fade_up: {
          from: { opacity: "0", transform: "translateY(14px)" },
          to:   { opacity: "1", transform: "translateY(0)" },
        },
        // Continuous signal flowing along a trace (loops, unlike one-shot `dash`)
        trace_flow: {
          from: { strokeDashoffset: "100" },
          to:   { strokeDashoffset: "0" },
        },
        // Gentle opacity pulse — golden-ratio rings, pads
        pulse_glow: {
          "0%, 100%": { opacity: "0.4" },
          "50%":      { opacity: "1" },
        },
        // Higher-contrast pulse — die cells "lighting up"
        cell_pulse: {
          "0%, 100%": { opacity: "0.12" },
          "50%":      { opacity: "0.85" },
        },
        // The landing page's waveform cursor sweeping across the trace (--scan is how far, in the SVG's own units)
        scan: {
          from: { transform: "translateX(0)" },
          to:   { transform: "translateX(var(--scan))" },
        },
        // Chip mascot antenna idle wiggle
        wiggle: {
          "0%, 100%": { transform: "rotate(-5deg)" },
          "50%":      { transform: "rotate(5deg)" },
        },
        // Antenna wags hard while the mascot hops — excited puppy energy
        wiggle_fast: {
          "0%, 100%": { transform: "rotate(-24deg)" },
          "50%":      { transform: "rotate(24deg)" },
        },
        // Glowing text — signup/login toggle link
        text_glow: {
          "0%, 100%": { textShadow: "0 0 4px rgb(var(--bf-phosphor) / 0.4)" },
          "50%":      { textShadow: "0 0 12px rgb(var(--bf-phosphor) / 0.95)" },
        },
        // Head shake reaction on incorrect login
        shake_x: {
          "0%, 100%": { transform: "translateX(0)" },
          "20%":      { transform: "translateX(-8px)" },
          "40%":      { transform: "translateX(8px)" },
          "60%":      { transform: "translateX(-6px)" },
          "80%":      { transform: "translateX(6px)" },
        },
        // Right-click reaction — mascot hops up like an excited pup
        jump: {
          "0%":       { transform: "translateY(0)" },
          "35%":      { transform: "translateY(-30px)" },
          "55%":      { transform: "translateY(-30px)" },
          "100%":     { transform: "translateY(0)" },
        },
      },
      animation: {
        blink:      "blink 1.1s step-end infinite",
        pulse_soft: "pulse_soft 1.5s ease-in-out infinite",
        slide_up:   "slide_up 0.15s ease-out both",
        glow:       "glow 2s ease-in-out infinite",
        float:      "float 4s ease-in-out infinite",
        dash:       "dash 2.4s linear forwards",
        fade_up:    "fade_up 0.5s ease-out both",
        trace_flow: "trace_flow 1.9s linear infinite",
        scan:       "scan 7s linear infinite",
        pulse_glow: "pulse_glow 6s ease-in-out infinite",
        cell_pulse: "cell_pulse 2.4s ease-in-out infinite",
        wiggle:      "wiggle 2.6s ease-in-out infinite",
        wiggle_fast: "wiggle_fast 0.14s ease-in-out infinite",
        text_glow:  "text_glow 2s ease-in-out infinite",
        shake_x:    "shake_x 0.5s ease-in-out",
        jump:       "jump 0.5s cubic-bezier(0.34,1.56,0.64,1)",
      },

      // ── Spacing extras ───────────────────────────────────────────────────
      height: {
        toolbar:  "48px",
        tabbar:   "36px",
        terminal: "240px",
      },
    },
  },
  plugins: [],
};

export default config;
