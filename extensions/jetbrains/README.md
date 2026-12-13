# BitFlow for JetBrains IDEs

Solve [BitFlow](https://bitflowvlsi.com)'s Verilog problems in IntelliJ IDEA, CLion, PyCharm or any IDE on the
IntelliJ Platform 2026.2 or newer. It depends only on the platform, so it loads in all of them.

**Tools | BitFlow**:

- **Open a Problem…** makes `<project>/<slug>/` with `design.v`, the public `tb.v` (or `harness.v` for formal problems)
  and `README.md`: the same folder `bitflow open`, the VS Code extension and the Neovim plugin make.
- **Simulate** (also in the editor's right-click menu) runs the design with its testbench. Compiler and lint messages
  open in the **BitFlow** tool window with clickable `file:line` links, and the waveform opens in its **Waveform** tab,
  drawn by the website's renderer.
- **Submit for Grading** grades the problem on the hidden tests. It counts like the website: XP, streak and league.
- **Run Formal Check…** runs a bounded model check, a proof or a cover search; a failing assertion shows its trace.
- **Today** shows your streak, the daily challenge, flashcards due and your league rank.
- **Sign In with a Token…** takes a personal access token from [bitflowvlsi.com/tokens](https://bitflowvlsi.com/tokens)
  with **learn**, **simulate**, **submit** and **formal** ticked. It's kept in the IDE's password safe.

## Build and test

```sh
./gradlew test buildPlugin      # the plugin zip lands in build/distributions/
./gradlew runIde                # a sandbox IDE with the plugin installed
```

Needs JDK 21. The first build downloads the IDE it builds against. `src/main/resources/web/wave.js` is the website's
waveform renderer, bundled by `node wave/build.mjs` (after `npm ci` in `extensions/vscode`); CI checks it's current.

To publish, sign and upload `build/distributions/*.zip` to the JetBrains Marketplace with your own account
(`signPlugin` and `publishPlugin` read their keys from environment variables; see the IntelliJ Platform Gradle Plugin docs).
