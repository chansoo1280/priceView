/** GitHub issue forms in .github/ISSUE_TEMPLATE (문의·버그 제보). Needs the repository to be public. */
const NEW_ISSUE = "https://github.com/chansoo1280/priceView/issues/new";

export const feedbackLinks = [
  { label: "문의하기", href: `${NEW_ISSUE}?template=question.yml` },
  { label: "버그 제보", href: `${NEW_ISSUE}?template=bug_report.yml` },
] as const;
