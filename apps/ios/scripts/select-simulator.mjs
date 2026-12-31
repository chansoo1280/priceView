import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
const list = JSON.parse(execFileSync("xcrun", ["simctl", "list", "devices", "available", "-j"], { encoding: "utf8" }));
const runtimes = Object.entries(list.devices).filter(([runtime]) => runtime.includes("iOS")).sort(([a],[b]) => b.localeCompare(a,"en",{numeric:true}));
const iphone = runtimes.flatMap(([,devices]) => devices).find(device => device.isAvailable && device.name.startsWith("iPhone"));
if (!iphone) throw new Error("Xcode runner has no available iPhone simulator");
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, "udid=" + iphone.udid + "\n");
console.log("Selected", iphone.name, iphone.udid);
