"use client";
import { useRef, useState } from "react";
import { AI_ASSISTANT_PROMPT } from "../config/aiPrompt";
import { settingList as list } from "./settingList";

type CopyState = "idle" | "done" | "failed";

const COPY_LABEL: Record<CopyState, string> = {
  idle: "프롬프트 복사",
  done: "복사했어요",
  failed: "복사 실패",
};

/** "AI 비서 연결하기" row: shows the assistant prompt in a popup with a copy button (spec 002 FR-18). */
export function AiAssistantItem() {
  const dialog = useRef<HTMLDialogElement>(null);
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
        AI 비서 연결하기 <span className={list.value}>›</span>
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
            AI 비서 연결하기
          </h2>
          <p id="ai-assistant-desc" className="text-14 text-muted">
            아래 내용을 복사해 AI 비서와의 대화에 붙여 넣고 궁금한 것을 물어보면, AI 비서가 이 앱의 데이터를 조회해 답해요.
          </p>
          <pre
            tabIndex={0}
            aria-label="AI 비서 프롬프트"
            className="max-h-[50vh] overflow-y-auto rounded-popover bg-page p-3 font-[inherit] text-13 leading-relaxed whitespace-pre-wrap break-keep select-text"
          >
            {AI_ASSISTANT_PROMPT}
          </pre>
          <p role="status" className="min-h-5 text-center text-13 text-muted">
            {copy === "done" && "프롬프트를 복사했어요."}
            {copy === "failed" && "복사할 수 없어요. 위 내용을 길게 눌러 직접 복사해 주세요."}
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={copyPrompt} className="h-11 flex-1 rounded-full bg-active text-16 font-semibold text-on-active">
              {COPY_LABEL[copy]}
            </button>
            <form method="dialog" className="flex-1">
              <button type="submit" className="h-11 w-full rounded-full border border-line text-16 font-semibold">
                확인
              </button>
            </form>
          </div>
        </div>
      </dialog>
    </li>
  );
}
