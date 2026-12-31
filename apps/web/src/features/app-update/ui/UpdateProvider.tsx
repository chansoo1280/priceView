"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useI18n } from "@/shared/i18n";
import { decide, validPolicy, type Policy } from "@/shared/lib/app-policy";
import { nativePlatform, nativePlugin, type NativeApp } from "@/shared/lib/native";
import { readStored, writeStored } from "@/shared/lib/storage";

type App = NativeApp & { getInfo(): Promise<{ version: string; build: string }> };
type Play = {
  check(): Promise<{ code: number; ready: boolean; downloading: boolean; resume: boolean;
    immediate: boolean; flexible: boolean }>;
  start(options: { immediate: boolean; target: number }): Promise<void>;
  complete(): Promise<void>;
  addListener(event: "changed", cb: () => void): Promise<{ remove(): Promise<void> }>;
};
type Versions = { current?: string; latest?: string; message?: string; platform?: "ios"; check?(): void };
const Updates = createContext<Versions | null>(null);
export const useUpdates = () => useContext(Updates);
type Prompt = { policy: Policy; kind: "optional" | "required" | "ready" };
const snoozeKey = (p: Policy) => "pv.postponed." + p.latestVersionCode;

export function UpdateProvider({ children }: { children: ReactNode }) {
  const { t: dict } = useI18n();
  const t = dict.update;
  // The check below runs once; it reads the text through a ref (the language never changes on a page).
  const text = useRef(t);
  text.current = t;
  const [versions, setVersions] = useState<Versions | null>(null);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const launching = useRef(false);

  useEffect(() => {
    const plugin = nativePlugin<App>("App");
    if (!plugin) return;
    const app = plugin;
    if (nativePlatform() === "ios") {
      let cancelled = false;
      setVersions({ platform: "ios" });
      void app.getInfo().then(info => {
        if (!cancelled) setVersions({ platform: "ios", current: info.version });
      }).catch(() => {});
      return () => { cancelled = true; };
    }
    if (nativePlatform() !== "android") return;
    const play = nativePlugin<Play>("PlayUpdate");
    let disposed = false;
    let active: AbortController | undefined;
    let manual = false;
    let resumed = false;
    let refreshPending = false;

    async function refresh(user = false) {
      const t = text.current;
      const unavailable = t.unavailable;
      manual ||= user;
      if (active || disposed) return;
      const controller = new AbortController();
      active = controller;
      const check = () => void refresh(true);
      const timer = setTimeout(() => controller.abort(), 3000);
      let current: string | undefined;
      let latest: string | undefined;
      let next: Prompt | null = null;
      let message = unavailable;
      try {
        const result = await Promise.race([
          Promise.all([
            app.getInfo().then(info => { current = info.version; return Number(info.build); }),
            fetch("/api/app-policy/android", { cache: "no-store", signal: controller.signal })
              .then(async r => {
                const p: unknown = r.ok ? await r.json() : null;
                if (validPolicy(p)) latest = p.latestVersionName;
                return p;
              }),
            play?.check().catch(() => undefined),
          ]),
          new Promise<never>((_, reject) => controller.signal.addEventListener("abort", () => reject(), { once: true })),
        ]);
        if (disposed) return;
        const [code, p, state] = result;
        if (!validPolicy(p) || !Number.isSafeInteger(code) || code < 1) return;
        const kind = decide(p, code, Number(readStored(snoozeKey(p))), Date.now(), manual);
        if (state?.resume && kind === "required" && !resumed && !launching.current) {
          next = { policy: p, kind };
          resumed = true;
          void play?.start({ immediate: true, target: p.minimumVersionCode }).catch(() => setError(text.current.unavailable));
        } else if (state?.ready && p.mode !== "off" && state.code > code) {
          next = { policy: p, kind: "ready" };
        } else if (state?.downloading) {
          message = t.downloading;
        } else if (kind === "none") {
          message = code >= p.latestVersionCode ? t.upToDate : t.noneOffered;
        } else if (state && (kind === "required"
          ? state.immediate && state.code >= p.minimumVersionCode
          : state.flexible && state.code >= p.latestVersionCode)) {
          next = { policy: p, kind };
          message = "";
        } else {
          message = t.playUnavailable;
        }
      } catch {
        // A missing plugin, timeout or policy error must release any previous block.
      } finally {
        clearTimeout(timer);
        active = undefined;
        if (!disposed) {
          setVersions({ current, latest, check, message: manual ? message : "" });
          setPrompt(next);
          if (manual || !next) setError("");
        }
        manual = false;
        if (refreshPending && !disposed) {
          refreshPending = false;
          void refresh();
        }
      }
    }

    setVersions({ check: () => void refresh(true) });
    const changed = () => {
      if (active) refreshPending = true;
      else void refresh();
    };
    const visible = () => { if (!document.hidden) changed(); };
    const listener = play?.addListener("changed", changed);
    document.addEventListener("visibilitychange", visible);
    changed();
    return () => {
      disposed = true;
      active?.abort();
      document.removeEventListener("visibilitychange", visible);
      void listener?.then(h => h.remove()).catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (prompt) dialog.current?.showModal();
    else dialog.current?.close();
  }, [prompt]);

  const required = prompt?.kind === "required";
  const ready = prompt?.kind === "ready";
  function later() {
    if (!prompt || required) return;
    if (!ready) writeStored(snoozeKey(prompt.policy), String(Date.now()));
    setPrompt(null);
    setError("");
  }

  async function install() {
    const play = nativePlugin<Play>("PlayUpdate");
    if (!play || !prompt || launching.current) return;
    launching.current = true;
    setBusy(true);
    setError("");
    try {
      if (ready) await play.complete();
      else await play.start({ immediate: required,
        target: required ? prompt.policy.minimumVersionCode : prompt.policy.latestVersionCode });
      if (!required) setPrompt(previous => previous === prompt ? null : previous);
    } catch {
      setError(t.failed);
    } finally {
      launching.current = false;
      setBusy(false);
    }
  }

  return (
    <Updates.Provider value={versions}>
      {children}
      {versions?.check && <dialog ref={dialog} data-update-dialog aria-labelledby="update-title"
        onCancel={e => { e.preventDefault(); later(); }}
        className="m-auto w-[min(90%,360px)] rounded-3xl bg-white p-6 text-ink backdrop:bg-black/50">
        <h2 id="update-title" className="text-lg font-bold">
          {ready ? t.readyTitle : required ? t.requiredTitle : t.optionalTitle}
        </h2>
        <p className="mt-3 text-14">{required ? t.requiredBody
          : ready ? t.readyBody : t.latest(prompt?.policy.latestVersionName ?? "")}</p>
        {error && <p role="alert" className="mt-2 text-14">{error}</p>}
        <div className="mt-5 grid gap-2">
          <button className="rounded-full bg-ink p-3 font-semibold text-white" disabled={busy} onClick={install}>
            {ready ? t.restartInstall : t.update}
          </button>
          {required ? <>
            <button className="p-2" onClick={versions.check}>{t.checkAgain}</button>
            <button className="p-2" onClick={() => nativePlugin<App>("App")?.exitApp()}>{t.exit}</button>
          </> : <button className="p-2" onClick={later}>{t.later}</button>}
        </div>
      </dialog>}
    </Updates.Provider>
  );
}
