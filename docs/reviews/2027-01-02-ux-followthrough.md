# 2026-12-23 UX review follow-through

Baseline: develop f8bfba813b4bb0b311b5dab1948972c10e0df266. Original findings and reproduction evidence: #97 and #99; do not treat historical observations as all fixed.

| Finding | Status / evidence |
|---|---|
| UX-01 different price weeks between screens | Original production observation; original isolated A→B test passed. Not reproduced; investigate actual cache invalidation consistency if observed again. No production cache changes. |
| UX-02 recommended all-market price opens saved market filter | Remains. Product decision: preserve the selected market with explicit source explanation or open the all-market context. No silent market preference change. |
| UX-03 change comparison basis | District table already labels comparison in DistrictPriceList.tsx. Group card shows basis date but not explicit previous-4-weeks comparison; adding visible copy requires design review. |
| UX-04 result target / interaction | Direct-name priority and keyboard Arrow/Escape already addressed. This PR closes outside pointer dismissal and links search and movers to the exact item anchor, retaining locale, district and stored market. Existing card appearance stays unchanged. |
| UX-05 category panel height and keyboard access | Current CategoryBrowser has active-panel sizing and inert/keyboard support; home E2E tests cover selected panel, empty panel, and slide transition. |
| UX-06 color contrasts | Current token contrast versus white / page gray (#e4e6e9): muted 6.10/4.88, up 5.88/4.70, down 7.61/6.08; all exceed 4.5:1 for these pairs. Not a full accessibility certification. |

## Actual browser evidence

Matched Linux-independent Windows headless Chromium/Edge build, 390×640, frozen KST date, same synthetic fixture. Search for 붉은고추 (300g), then tap the visible result. Target card was y567.53–731.30 (44% visible) before and y436.53–600.30 (100% visible) after. Tapping the home title closes the search popup in the candidate while retaining the text for reopening. Screenshots below intentionally show interaction changes, not a redesign.

- [Before search dismissal](2027-01-02-ux-followthrough/before-outside-click.png) / [After](2027-01-02-ux-followthrough/after-outside-click.png)
- [Before exact item](2027-01-02-ux-followthrough/before-selected-item.png) / [After](2027-01-02-ux-followthrough/after-selected-item.png)

Typecheck, FSD lint, web unit 37/37, selected home/proposals/English E2E 30/30, refined exact-target test 5/5. Synthetic fixture only; no live DB or deployment. No visual baseline changes.
