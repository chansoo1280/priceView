/** Shared capture/verification coverage rules; integer CSS pixels, no viewport mutation. */
export function scrollPlan(width,height,documentWidth,documentHeight){
 for(const n of [width,height,documentWidth,documentHeight])if(!Number.isSafeInteger(n)||n<=0)throw Error("Invalid scroll dimensions");
 if(documentWidth!==width)throw Error("Horizontal document overflow");
 const max=Math.max(0,documentHeight-height),step=Math.max(1,Math.floor(height/2)),offsets=[0];
 for(let y=step;y<max;y+=step){offsets.push(y);if(offsets.length>=24)throw Error("Scroll segment cap exceeded");}
 if(max!==0)offsets.push(max);
 if(offsets.length>24)throw Error("Scroll segment cap exceeded");
 return {width,height,documentWidth,documentHeight,max,step,offsets};
}
export function geometryAnchor(d){
 return JSON.stringify({horizontal:d.document[2],tabs:d.geometry.filter(x=>x.role==="tab").map(x=>[x.selected,x.expanded]),horizontalTracks:d.geometry.filter((x,i)=>x.role==="tablist"||d.geometry[i+1]?.role==="tabpanel").map(x=>[x.tag,x.role,x.scroll[0],x.scroll[2],x.rect[2]])});
}
export function assertScrollGeometry(d,plan,offset,anchor){
 if(JSON.stringify(d.viewport)!==JSON.stringify([plan.width,plan.height])||JSON.stringify(d.document)!==JSON.stringify([plan.documentWidth,plan.documentHeight,0,offset]))throw Error("Scroll position, viewport or document bounds drift");
 if(geometryAnchor(d)!==anchor)throw Error("Horizontal/tab anchor drift");
}
