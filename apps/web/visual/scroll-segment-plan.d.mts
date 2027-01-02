export interface ScrollPlan {width:number;height:number;documentWidth:number;documentHeight:number;max:number;step:number;offsets:number[]}
export function scrollPlan(width:number|undefined,height:number|undefined,documentWidth:number|undefined,documentHeight:number|undefined):ScrollPlan;
export function geometryAnchor(details:unknown):string;
export function assertScrollGeometry(details:unknown,plan:ScrollPlan,offset:number,anchor:string):void;
