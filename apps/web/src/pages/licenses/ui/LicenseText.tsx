"use client";

import { useState } from "react";

export function LicenseText({ title, url, loading, failed, fullText }: {
  title: string; url: string; loading: string; failed: string; fullText: string;
}) {
  const [text, setText] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "loaded" | "failed">("idle");

  async function load() {
    if (state === "loading" || state === "loaded") return;
    setState("loading");
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error("License text unavailable");
      setText(await response.text());
      setState("loaded");
    } catch {
      setState("failed");
    }
  }

  return (
    <details className="rounded-popover bg-surface shadow-raised"
      onToggle={event => { if (event.currentTarget.open) void load(); }}>
      <summary className="min-h-13.5 cursor-pointer px-4.5 py-3 font-semibold text-ink-strong
        focus-visible:outline-2 focus-visible:outline-active focus-visible:rounded-popover">
        {title}
      </summary>
      <div className="min-w-0 space-y-3 px-4.5 pb-4">
        {state === "loading" && <p role="status" className="text-muted">{loading}</p>}
        {state === "failed" && (
          <button type="button" className="underline" onClick={() => void load()}>{failed}</button>
        )}
        {text !== null && (
          <pre lang="en" className="max-w-full whitespace-pre-wrap break-words text-13 leading-doc select-text">{text}</pre>
        )}
        <a href={url} target="_blank" rel="noreferrer" className="block underline text-muted">{fullText}</a>
      </div>
    </details>
  );
}
