# bitflow.nvim

[BitFlow](https://bitflowvlsi.com) in Neovim (0.9 or newer), on top of the `bitflow` CLI.

| Command | What it does |
| --- | --- |
| `:BitflowProblems` | pick a problem (`vim.ui.select`) and open it |
| `:BitflowOpen <slug>` | make `./<slug>/` with `design.v`, the public `tb.v` and `README.md`, and open the file you write |
| `:BitflowSim` | simulate the problem (or this file with the `tb.v` / `*_tb.v` next to it): compiler and lint messages go to the quickfix list, and the waveform opens in a floating terminal |
| `:BitflowSubmit` | grade on the hidden tests; counts like the website (XP, streak, league); failing cases go to quickfix |
| `:BitflowFormal [bmc\|prove\|cover]` | formal check of this file; a failing assertion opens its counterexample |
| `:BitflowWave [file]` | the terminal waveform viewer: ← → pan, + - zoom, [ ] cursor, q closes |
| `:BitflowToday` | streak, daily challenge, flashcards due, league rank |

## Install

The CLI is `cli/bitflow.mjs` in this repository (Node 18+, no dependencies). Make a token at
[bitflowvlsi.com/tokens](https://bitflowvlsi.com/tokens) with **learn**, **simulate**, **submit** and **formal** ticked,
then run `node cli/bitflow.mjs login` once (or set `BITFLOW_TOKEN`).

With lazy.nvim:

```lua
{
  dir = "path/to/bitflow/extensions/nvim",
  config = function()
    require("bitflow").setup({ cmd = { "node", "path/to/bitflow/cli/bitflow.mjs" } })
  end,
}
```

`setup` takes `cmd` (how to run the CLI; default `{ "bitflow" }`) and `url` (another BitFlow site).

A problem folder is the same one `bitflow open` and the VS Code extension make, so you can switch between them.

Self-check: `nvim --headless -u NONE -l extensions/nvim/tests/run.lua`.
