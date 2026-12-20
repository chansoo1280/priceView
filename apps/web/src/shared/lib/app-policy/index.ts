export type Policy = {
  schemaVersion: 1;
  latestVersionName: string;
  latestVersionCode: number;
  minimumVersionCode: number;
  mode: "off" | "recommend" | "enforce";
};

export function validPolicy(input: unknown): input is Policy {
  if (!input || typeof input !== "object") return false;
  const p = input as Policy;
  return p.schemaVersion === 1 && typeof p.latestVersionName === "string" &&
    !!p.latestVersionName.trim() && Number.isSafeInteger(p.minimumVersionCode) &&
    Number.isSafeInteger(p.latestVersionCode) && p.minimumVersionCode > 0 &&
    p.minimumVersionCode <= p.latestVersionCode && ["off", "recommend", "enforce"].includes(p.mode);
}

export const WEEK = 7 * 24 * 60 * 60 * 1000;

export function decide(p: Policy, code: number, postponedAt: number, now: number, manual: boolean) {
  if (!validPolicy(p) || !Number.isSafeInteger(code) || code < 1 || p.mode === "off" ||
      code >= p.latestVersionCode) return "none";
  if (p.mode === "enforce" && code < p.minimumVersionCode) return "required";
  if (!manual && postponedAt > 0 && now >= postponedAt && now - postponedAt < WEEK) return "none";
  return "optional";
}
