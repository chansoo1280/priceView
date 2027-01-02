import test from "node:test";
import assert from "node:assert/strict";
import {scrollPlan,geometryAnchor,assertScrollGeometry} from "../visual/scroll-segment-plan.mjs";
test("fixed overlap covers short and tall documents, exact endpoint",()=>{
 assert.deepEqual(scrollPlan(390,844,390,400).offsets,[0]);
 const p=scrollPlan(390,844,390,1399);assert.deepEqual(p.offsets,[0,422,555]);
 assert.equal(p.offsets.at(-1)+p.height,p.documentHeight);
 for(let i=1;i<p.offsets.length;i++)assert.ok(p.offsets[i]-p.offsets[i-1]<=p.height);
 assert.throws(()=>scrollPlan(390,844,390,50_000),/cap exceeded/);
 assert.throws(()=>scrollPlan(390,844,391,1399),/Horizontal/);
});
test("detect offset/viewport/bounds and tab/track anchor drift",()=>{
 const p=scrollPlan(390,844,390,1399),d={viewport:[390,844],document:[390,1399,0,422],geometry:[{role:"tab",selected:"true"},{role:"tablist",tag:"DIV",rect:[0,0,100,50],scroll:[10,0,500,50]}]};
 const a=geometryAnchor(d);assert.doesNotThrow(()=>assertScrollGeometry(d,p,422,a));
 for(const change of [{...d,document:[390,1399,0,421]},{...d,document:[390,1400,0,422]},{...d,viewport:[390,845]}])assert.throws(()=>assertScrollGeometry(change,p,422,a),/bounds drift/);
 assert.throws(()=>assertScrollGeometry({...d,geometry:[...d.geometry.slice(0,1),{...d.geometry[1],scroll:[11,0,500,50]}]},p,422,a),/anchor drift/);
});
