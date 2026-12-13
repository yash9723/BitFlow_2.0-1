# BitFlow for Chrome, Edge and Firefox

A Manifest V3 extension with two parts:

- **Open in BitFlow** — on a Verilog, SystemVerilog or VHDL file on GitHub or GitLab, a button opens the file in
  BitFlow's Sandbox. The file travels in the URL fragment of `bitflowvlsi.com/import`, which never reaches a server,
  and the page asks before it replaces anything in your Sandbox.
- **The toolbar popup** — sign in with a personal access token that has the **learn** scope
  ([make one](https://bitflowvlsi.com/tokens)) to see your streak, today's daily challenge, flashcards due and your
  league rank. The token is kept in the extension's storage in this browser only.

It asks for storage and for three sites: github.com and gitlab.com (for the button) and bitflowvlsi.com (for the popup).
It has no background script and reads nothing else.

## Build and load

```sh
node build.mjs            # writes dist/ (copies the shared API client, cli/api.mjs)
```

- Chrome or Edge: `chrome://extensions` → Developer mode → **Load unpacked** → `dist/`.
- Firefox (121+): `about:debugging` → This Firefox → **Load Temporary Add-on** → `dist/manifest.json`.

To publish, zip the contents of `dist/` (CI keeps one as the `bitflow-browser` artifact) and upload it to the Chrome
Web Store, Edge Add-ons or addons.mozilla.org. Stores ask for PNG icons and screenshots; add them before publishing.

`node build.mjs --origin http://localhost:3100` points it at a local BitFlow. The e2e test
(`bitflow_frontend/e2e/extensions.spec.ts`) loads it in Chromium against a stubbed GitHub page.
