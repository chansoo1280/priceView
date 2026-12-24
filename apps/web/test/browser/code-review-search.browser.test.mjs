// Real client hook + component interaction without a Next server, DB or external network.
// Run from apps/web: node --test test/browser/code-review-search.browser.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const web = fileURLToPath(new URL("../../", import.meta.url));
const require = createRequire(import.meta.url);
// tsx already owns this test-time TypeScript/JSX bundler. No extra package or
// production configuration is needed for the small isolated component fixture.
const { build } = createRequire(require.resolve("tsx/package.json"))("esbuild");

test("review 08 actual Chromium: latest query result already displayed must not remain aria-busy", async () => {
  const bundled = await build({
    stdin: {
      contents: `
        import React from "react";
        import { createRoot } from "react-dom/client";
        import { flushSync } from "react-dom";
        import { LangProvider } from "@/shared/i18n";
        import { PriceSearchSection } from "./src/pages/home/ui/PriceSearchSection";
        const items = [{ id: 1, name: "사과", altName: "", groupSlug: "apple", groupName: "사과" }];
        const root = createRoot(document.getElementById("root"));
        flushSync(() => root.render(<LangProvider lang="ko"><PriceSearchSection gu="mapo" items={items} /></LangProvider>));
      `,
      resolveDir: web,
      loader: "tsx",
    },
    absWorkingDir: web,
    tsconfig: web + "tsconfig.json",
    jsx: "automatic",
    bundle: true,
    write: false,
    platform: "browser",
    format: "iife",
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
    // The only replaced view primitive is Next's navigation Link. Actual
    // search hook, list, input, context and dictionaries are bundled unmodified.
    plugins: [{
      name: "isolate-next-routing",
      setup(plugin) {
        plugin.onResolve({ filter: /^next\/link$/ }, () => ({ path: "link", namespace: "fixture" }));
        plugin.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
          loader: "tsx",
          resolveDir: web,
          contents: 'import React from "react"; export default function Link(props) { return <a {...props}/>; }',
        }));
      },
    }],
  });
  const browser = await chromium.launch({ headless: true, args: ["--disable-background-networking"] });
  try {
    const context = await browser.newContext();
    await context.route("**/*", route => route.abort()); // no site or data requests
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const base = new Date("2026-12-23T00:00:00Z");
    await page.clock.install({ time: base });
    await page.clock.pauseAt(new Date(base.getTime() + 10_000));
    await page.setContent('<div id="root"></div>');
    await page.addScriptTag({ content: bundled.outputFiles[0].text });
    const input = page.locator('input[type="search"]');
    assert.equal(await input.count(), 1);
    await page.clock.runFor(350); // settle mount's initial debounce
    assert.equal(await input.getAttribute("aria-busy"), "false", "control: initial debounce settled");

    // Enter actual text through the real input. Time stays frozen until explicitly
    // moved, so a synthetic test cannot skip the outstanding 300 ms debounce.
    await input.fill("사과");
    const result = page.locator('#search-results a[href="/mapo/apple"]');
    await result.waitFor({ state: "visible", timeout: 3000 });
    assert.equal(await result.count(), 1);
    assert.equal(await result.locator("span").first().innerText(), "사과");
    const actual = await input.getAttribute("aria-busy");
    // Follow through the same live component state, with time advanced.
    await page.clock.runFor(300);
    assert.equal(await input.getAttribute("aria-busy"), "false", "control: real debounce completion");
    assert.deepEqual(errors, [], "browser JS errors are fixture failures, not reproduction");
    assert.notEqual(actual, "true", "current query's complete visible result was already present while aria-busy=true");
  } finally { await browser.close(); }
});
