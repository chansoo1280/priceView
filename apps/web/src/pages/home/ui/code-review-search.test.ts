import assert from "node:assert/strict";
import { test } from "node:test";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LangProvider } from "@/shared/i18n";
import { PriceSearchInput } from "./PriceSearchInput";

test("review 08: rendered current search result cannot still claim the search is busy", () => {
  // The real hook's state immediately after a query change:
  // query is current, filteredItems is the old debounce result and isSearching=true.
  // Current UI renders an immediate result, so the actual list is already ready.
  const items = [{ id: 1, name: "사과", altName: "", groupSlug: "apple", groupName: "사과" }];
  const tree = createElement(LangProvider, {lang: "ko", children: createElement(PriceSearchInput, {
    gu: "mapo", items, query: "사과", onQueryChange: () => {}, filteredItems: [], isSearching: true,
  })});
  // Next normally supplies the automatic JSX runtime; tsx uses the classic JSX
  // transform for the project\u0027s preserve setting. Supply only that test-time global.
  const prior = Object.getOwnPropertyDescriptor(globalThis, "React");
  Object.defineProperty(globalThis, "React", { value: React, configurable: true });
  let html: string;
  try { html = renderToStaticMarkup(tree); } finally {
    if (prior) Object.defineProperty(globalThis, "React", prior);
    else Reflect.deleteProperty(globalThis, "React");
  }
  assert.match(html, /href="\/mapo\/apple"/, "current query's result is already present");
  assert.doesNotMatch(html, /aria-busy="true"/, "a result already rendered for current query must not claim it is pending");
});
