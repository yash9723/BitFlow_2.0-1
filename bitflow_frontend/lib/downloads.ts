/**
 * lib/downloads.ts — the editor and browser extensions people can download from the site (public/downloads), built from ../extensions.
 * GitHub's "Editor extensions" jobs build, test and keep them; scripts/extension-downloads.check.ts fails when one is older than its source.
 */
export const EXTENSIONS = [
  { id: "vscode", name: "VS Code", file: "bitflow-vscode-0.1.0.vsix", about: "Also Cursor, VSCodium and Windsurf" },
  { id: "jetbrains", name: "JetBrains", file: "bitflow-jetbrains-0.1.0.zip", about: "IntelliJ IDEA, CLion, PyCharm and others, 2026.2 or newer" },
  { id: "nvim", name: "Neovim", file: "bitflow-nvim-0.1.0.zip", about: "0.9 or newer, with the bitflow command" },
  { id: "browser", name: "Chrome, Edge and Firefox", file: "bitflow-browser-0.1.0.zip", about: "Opens files from GitHub and GitLab in the Sandbox" },
] as const;
