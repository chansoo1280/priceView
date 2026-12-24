/** Grouped rows on the settings screen (shared with CreditsItem). */
export const settingList = {
  tile: "flex h-full min-h-23 w-full flex-col items-center justify-center gap-2 rounded-popover bg-tile px-2.5 py-3 text-center text-15 font-semibold leading-snug text-ink-strong shadow-raised [overflow-wrap:anywhere] [&:lang(ja)]:[word-break:auto-phrase] [&:lang(ko)]:break-keep hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-active",
  section: "mx-4 mb-6",
  heading: "mx-1.5 mb-2 text-14 font-semibold text-muted",
  list: "divide-y divide-divider overflow-hidden rounded-pill shadow-raised",
  item: "flex min-h-13.5 items-center justify-between gap-3 px-4.5 py-3 text-16",
  value: "text-right text-14 text-muted",
} as const;
