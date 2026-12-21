"use client";
import { useRef, useState } from "react";
import { useI18n } from "@/shared/i18n";
import { AI_ASSISTANT_PROMPT } from "../config/aiPrompt";
import { settingList as list } from "./settingList";

type CopyState = "idle" | "done" | "failed";

/** "AI 비서 연결하기" row: shows the assistant prompt in a popup with a copy button (spec 002 FR-18). */
export function AiAssistantItem() {
  const dialog = useRef<HTMLDialogElement>(null);
  const { t: dict } = useI18n();
  const t = dict.ai;
  const copyLabel: Record<CopyState, string> = { idle: t.copy, done: t.copied, failed: t.copyFailed };
  const [copy, setCopy] = useState<CopyState>("idle");

  const open = () => {
    setCopy("idle");
    dialog.current?.showModal();
  };

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(AI_ASSISTANT_PROMPT);
      setCopy("done");
    } catch {
      setCopy("failed");
    }
  };

  return (
    <li>
      <button type="button" className={`${list.item} w-full bg-transparent text-left`} onClick={open}>
        {t.title} <span className={list.value}>›</span>
      </button>
      <dialog
        ref={dialog}
        className="m-auto w-[min(400px,calc(100vw-32px))] rounded-card bg-surface p-0 text-ink shadow-dialog backdrop:bg-black/40"
        aria-labelledby="ai-assistant-title"
        aria-describedby="ai-assistant-desc"
        onClick={(e) => {
          // Tap outside the box closes it.
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div className="flex flex-col gap-3 px-5 pt-6 pb-5">
          <h2 id="ai-assistant-title" className="text-center text-18 font-bold text-ink-strong">
            {t.title}
          </h2>
          <p id="ai-assistant-desc" className="text-14 text-muted">
            {t.desc}
            {t.koreanOnly && (
              <>
                {" "}
                {t.koreanOnly}
              </>
            )}
          </p>
          <pre
            tabIndex={0}
            aria-label={t.promptLabel}
            lang="ko"
            className="max-h-[50vh] overflow-y-auto rounded-popover bg-page p-3 font-[inherit] text-13 leading-relaxed whitespace-pre-wrap break-keep select-text"
          >
            {AI_ASSISTANT_PROMPT}
          </pre>
          <p role="status" className="min-h-5 text-center text-13 text-muted">
            {copy === "done" && t.copiedStatus}
            {copy === "failed" && t.copyFailedStatus}
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={copyPrompt} className="h-11 flex-1 rounded-full bg-active text-16 font-semibold text-on-active">
              {copyLabel[copy]}
            </button>
            <form method="dialog" className="flex-1">
              <button type="submit" className="h-11 w-full rounded-full border border-line text-16 font-semibold">
                {dict.common.ok}
              </button>
            </form>
          </div>
        </div>
      </dialog>
    </li>
  );
}
