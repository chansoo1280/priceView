/**
 * Long words in the narrow settings tiles and source table: `<wbr>` lets them wrap at a word
 * boundary instead of mid-word, without changing the text or accessible name (E2E taps by text).
 */
const BREAK_AFTER = ["개인정보", "소비자", "消費者", "プライバシー", "品目"];

export function Breakable({ text }: { text: string }) {
  const head = BREAK_AFTER.find((prefix) => text.startsWith(prefix) && text.length > prefix.length);
  return head ? <>{head}<wbr />{text.slice(head.length)}</> : <>{text}</>;
}
