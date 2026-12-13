// content.js — on GitHub and GitLab, an "Open in BitFlow" button on Verilog, SystemVerilog and VHDL files. It reads
// the raw file and opens BitFlow's /import page with the file in the URL fragment, which never reaches a server;
// /import asks before it puts anything in the Sandbox. GitHub navigates without page loads, so the URL is watched.
(() => {
  const ORIGIN = globalThis.BITFLOW_ORIGIN;
  const LABEL = "Open in BitFlow";
  const HDL = /\.(s?v|vhdl?)$/i;
  const MAX = 200_000;

  /** The HDL file this page shows, with its raw URL, or null. */
  function fileHere() {
    const { hostname, pathname, origin } = location;
    if (!HDL.test(pathname)) return null;
    const raw = hostname === "github.com"
      ? /^\/[^/]+\/[^/]+\/blob\//.test(pathname) && pathname.replace(/^(\/[^/]+\/[^/]+)\/blob\//, "$1/raw/")
      : pathname.includes("/-/blob/") && pathname.replace("/-/blob/", "/-/raw/");
    return raw ? { raw: origin + raw, name: decodeURIComponent(pathname.split("/").pop()) } : null;
  }

  const base64url = (text) => {
    let bin = "";
    for (const b of new TextEncoder().encode(text)) bin += String.fromCharCode(b);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };

  async function open(file, button) {
    const tab = window.open("about:blank", "_blank");   // opened inside the click, so no pop-up blocker
    if (tab) tab.opener = null;
    button.textContent = "Opening…";
    try {
      const res = await fetch(file.raw);
      if (!res.ok) throw new Error(`${location.hostname} answered ${res.status} for the raw file.`);
      const code = await res.text();
      if (code.length > MAX) throw new Error("This file is too big for the Sandbox (200 KB at most).");
      const url = `${ORIGIN}/import#bitflow-import=${base64url(JSON.stringify({ name: file.name, code, from: location.href }))}`;
      if (tab) tab.location.href = url; else window.open(url, "_blank", "noopener");
    } catch (e) {
      tab?.close();
      alert(`BitFlow: ${e.message}`);
    } finally {
      button.textContent = LABEL;
    }
  }

  let button = null;
  function sync() {
    const file = fileHere();
    if (!file) { button?.remove(); button = null; return; }
    if (!button) {
      button = Object.assign(document.createElement("button"), { type: "button", textContent: LABEL, title: "Open this file in BitFlow's Sandbox" });
      Object.assign(button.style, {
        position: "fixed", right: "20px", bottom: "20px", zIndex: "2147483647", padding: "8px 14px", cursor: "pointer",
        font: "600 13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", color: "#8affb8", background: "#0a0f0c",
        border: "1px solid #2f8f5b", borderRadius: "8px", boxShadow: "0 4px 16px rgba(0,0,0,.35)",
      });
      document.body.append(button);
    }
    button.onclick = () => open(file, button);
  }

  sync();
  let last = location.href;
  setInterval(() => {
    if (location.href === last && (!button || button.isConnected)) return;
    last = location.href;
    if (button && !button.isConnected) button = null;
    sync();
  }, 800);
})();
