import test from "node:test";
import assert from "node:assert/strict";
import { stableFrame } from "../visual/stable-frame.ts";

test("returns last buffer only after two consecutive identical frames", async () => {
  const frames = [Buffer.from("first"), Buffer.from("next"), Buffer.from("first"), Buffer.from("first")];
  const final = frames[3]!;
  let calls = 0;
  const result = await stableFrame(async () => frames[calls++]!);
  assert.equal(calls, 4);
  assert.strictEqual(result, final);
});
test("unstable captures fail rather than choosing a frame", async () => {
  let calls = 0;
  await assert.rejects(stableFrame(async () => Buffer.from(String(calls++)), {maxSamples:3}), /did not reach/);
  assert.equal(calls, 3);
});
test("bounded timeout disallows identical frame arriving past deadline", async () => {
  let now=0;
  const frame = Buffer.from("same");
  const budgets:number[]=[];
  await assert.rejects(stableFrame(async ms=>{budgets.push(ms);now+=3;return frame;},{timeoutMs:5,now:()=>now}), /did not reach/);
  assert.deepEqual(budgets,[5,2]);
});
test("capture/navigation exception is a real failure", async () => {
  await assert.rejects(stableFrame(async()=>{throw new Error("navigation cancelled")}), /navigation cancelled/);
});