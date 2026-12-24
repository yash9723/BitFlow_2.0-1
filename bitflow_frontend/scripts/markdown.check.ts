/** scripts/markdown.check.ts — the small Markdown used by problems, comments and READMEs (renderMarkdown in components/ArenaProblemStatement.tsx). */
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
(globalThis as { React?: unknown }).React = React;      // tsx compiles JSX to React.createElement

(async () => {
  const { renderMarkdown } = await import("@/components/ArenaProblemStatement");
  const html = (md: string) => renderToStaticMarkup(renderMarkdown(md) as React.ReactElement).replace(/ class="[^"]*"/g, ""), count = (s: string, tag: string) => s.split(`<${tag}>`).length - 1;
  assert.equal(html("a **bold\nword** here"), "<p>a <strong>bold word</strong> here</p>", "bold over two lines");
  assert.equal(html("**While `rst` is high:** y is 0"), "<p><strong>While <code>rst</code> is high:</strong> y is 0</p>", "code inside bold");
  assert.equal(count(html("use `timescale 1ns\nthen this\nand this"), "p"), 3, "a mark that's never closed doesn't swallow the next lines");
  assert.match(html("| a | b |\n|---|---|\n| `x \\| y` | 1 |"), /<td><code>x \| y<\/code><\/td><td>1<\/td>/, "a \\| inside a table cell");
  assert.match(html("# Title\ntext"), /<h2>Title<\/h2><p>text<\/p>/, "a top-level heading");
  assert.equal(count(html("- one\n  - under one\n* two"), "li"), 3, "points, and a point under a point");
  assert.doesNotMatch(html("[x](javascript:alert(1)) <img src=x onerror=alert(1)>"), /<a|<img/, "no unsafe links and no HTML");
  console.log("markdown: ok");
})().catch((e) => { console.error(e); process.exit(1); });
