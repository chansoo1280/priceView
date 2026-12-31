// The CLI owns this manifest; preserve its generated package identities/paths.
// Pin the reviewed native Swift dependency rather than silently accepting a new MIT notice.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const path = resolve(dirname(fileURLToPath(import.meta.url)), "../ios/App/CapApp-SPM/Package.swift");
const source = readFileSync(path, "utf8");
if (!source.includes("symlinks/capacitor-ios") || !source.includes("CapacitorGeolocation") || !source.includes("CapacitorApp")) {
  throw new Error("Capacitor sync did not generate the expected iOS package graph");
}
const pin = '.package(url: "https://github.com/ionic-team/ion-ios-geolocation.git", exact: "3.0.0")';
if (!source.includes(pin)) {
  const expected = "    ],\n    targets:";
  if (!source.includes(expected)) throw new Error("Unexpected generated SwiftPM manifest");
  writeFileSync(path, source.replace(expected, ",\n        " + pin + "\n" + expected));
}
