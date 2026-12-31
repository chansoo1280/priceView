import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
const list = JSON.parse(execFileSync("xcrun", ["simctl", "list", "devices", "available", "-j"], { encoding: "utf8" }));
const runtimes = Object.entries(list.devices).filter(([runtime]) => runtime.includes("iOS")).sort(([a],[b]) => b.localeCompare(a,"en",{numeric:true}));
const devices = runtimes.flatMap(([,devices]) => devices).filter(device => device.isAvailable);
// Select a standard, numbered iPhone, not a special windowed/foldable form factor (e.g. iPhone Duo).
// On iOS 27.2 the Duo reported a device rotation but retained a portrait app window. Its
// distinct layout is not equivalent to ordinary iPhone landscape and requires separate coverage.
const iphone = devices.find(device => /^iPhone \d+(?: (?:Pro|Pro Max|Plus|mini|Air))?$/i.test(device.name));
if (!iphone) throw new Error("Xcode runner has no available standard iPhone simulator: " + devices.map(device => device.name).join(", "));
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, "udid=" + iphone.udid + "\n");
console.log("Selected", iphone.name, iphone.udid);
