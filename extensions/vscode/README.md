# BitFlow for VS Code

Solve [BitFlow](https://bitflowvlsi.com)'s Verilog problems without leaving your editor. Works in VS Code, and in
Cursor, VSCodium and Windsurf through Open VSX.

- **Problems** in the activity bar: open one and you get `design.v`, the public `tb.v` and the statement side by side.
- **Simulate** (the ▶ in the editor title): the log in the BitFlow output, compiler and lint messages as squiggles,
  and the waveform drawn next to your code.
- **Submit for grading**: the hidden tests run on BitFlow and the result counts like the website: XP, streak, league.
- **Run formal check**: bounded check, proof or cover; a failing assertion opens its counterexample as a waveform.
- **Your streak** in the status bar, with the daily challenge, flashcards due and your league one click away.

## Sign in

Make a personal access token at [bitflowvlsi.com/tokens](https://bitflowvlsi.com/tokens) and tick **learn**,
**simulate**, **submit** and **formal**. Run **BitFlow: Sign in with a token** and paste it. The token is kept in the
editor's secret storage; revoke it on the tokens page at any time.

A problem folder is the same one the `bitflow` CLI makes (`bitflow open <slug>`), so you can switch between the two.

## Settings

- `bitflow.url`: the BitFlow site (default `https://bitflowvlsi.com`).
- `bitflow.formalDepth`: steps a formal check explores (default 20).
