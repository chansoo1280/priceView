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
test("equal screenshot bytes do not pass when geometry changes between render cycles",async()=>{
  let observation=0,cycles=0;
  await assert.rejects(stableFrame(async()=>Buffer.from("same"),{maxSamples:3,settle:async()=>{cycles++;},observe:async()=>({ready:true,fingerprint:String(Math.floor(observation++/2))})}),/did not reach/);
  assert.equal(cycles,3);
});
test("equal screenshot bytes do not pass when geometry changes inside each capture",async()=>{
  let observation=0;
  await assert.rejects(stableFrame(async()=>Buffer.from("same"),{maxSamples:3,observe:async()=>({ready:true,fingerprint:String(observation++)})}),/did not reach/);
});
test("network/font/animation readiness false zeros prior matching candidates",async()=>{
  const readiness=[true,true,false,false,true,true,true,true];let index=0,captures=0,settles=0;
  const result=await stableFrame(async()=>{captures++;return Buffer.from("same");},{settle:async()=>{settles++;},observe:async()=>({ready:readiness[index++]!,fingerprint:"same"})});
  assert.equal(result.toString(),"same");assert.equal(captures,4);assert.equal(settles,4);
});
test("unstable capture preserves every actual raw frame and geometry observations",async()=>{
  let captures=0,observations=0;let saved:unknown[]=[];
  await assert.rejects(stableFrame(async()=>Buffer.from(String(captures++)),{maxSamples:3,observe:async()=>({ready:true,fingerprint:String(observations++),details:{geometry:"measured"}}),onFailure:(samples,reason)=>{saved=samples;assert.match(reason,/did not reach/);}}),/did not reach/);
  assert.equal(saved.length,3);assert.deepEqual(saved.map(x=>(x as {frame:Buffer}).frame.toString()),["0","1","2"]);
});
test("render boundary timeout cannot produce a stable screenshot",async()=>{
  let captures=0;
  await assert.rejects(stableFrame(async()=>{captures++;return Buffer.from("same");},{timeoutMs:10,settle:()=>new Promise(()=>{})}),/did not reach/);
  assert.equal(captures,0);
});