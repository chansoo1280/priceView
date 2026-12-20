import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { AI_ASSISTANT_PROMPT } from "./aiPrompt";

const SPEC = new URL("../../../../../../docs/specs/002-openapi/specification.md", import.meta.url);

test("AI 비서 프롬프트가 스펙 부록 A 원문과 같다", () => {
  const appendix = readFileSync(SPEC, "utf8").split("## 부록 A.")[1];
  assert.ok(appendix, "부록 A heading not found in the spec");
  const quoted = appendix
    .split(/\r?\n/)
    .filter((line) => line.startsWith(">"))
    .map((line) => line.replace(/^> ?/, ""))
    .join("\n");
  assert.equal(AI_ASSISTANT_PROMPT, quoted);
});
