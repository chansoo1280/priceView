/** Decorative, monochrome settings icons. Labels remain real text on the actions. */
const artwork = {
  intro: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-9v.1" /></>,
  credits: <><circle cx="10" cy="8" r="3" /><path d="M4 20v-2a6 6 0 0 1 12 0v2m0-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5" /></>,
  ai: <><path d="m10 4 1.8 5.2L17 11l-5.2 1.8L10 18l-1.8-5.2L3 11l5.2-1.8ZM19 3l.8 2.2L22 6l-2.2.8L19 9l-.8-2.2L16 6l2.2-.8ZM18 16l.8 2.2L21 19l-2.2.8L18 22l-.8-2.2L15 19l2.2-.8Z" /></>,
  privacy: <><path d="M12 3c3 2.2 5.2 3 8 3.6v5.1c0 4.4-3 7.9-8 10.3-5-2.4-8-5.9-8-10.3V6.6C6.8 6 9 5.2 12 3Z" /><path d="m8.6 12.1 2.3 2.3 4.5-5" /></>,
  data: <><ellipse cx="12" cy="6" rx="8" ry="3" /><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" /></>,
} as const;

export function SettingsIcon({ name, small = false }: { name: keyof typeof artwork; small?: boolean }) {
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={small ? "size-5 shrink-0" : "size-7 shrink-0"}>
    {artwork[name]}
  </svg>;
}
