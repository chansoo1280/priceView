# 2026-12-23 review follow-through (2027-01-02)

Baseline: develop f8bfba8. Original reviews: #96 (collector), #97 (UX), #98/#99 (repro fixtures). The historical findings are retained in their original PRs.

## Collector findings

| Finding | Status / evidence |
|---|---|
| 01 Dry run prune/validate | Fixed: common CLI guard before DB access; report/untranslated remain read-only; fixture covers prune, validate and aggregate rejection. |
| 02 Premature API success | Fixed: API batch completion is deferred until collection-wide validation/finalization, including late exceptions, and failure telemetry cannot overwrite already-recorded phase2 results. Mock-DB regression exercises late historical query failure after writes. |
| 03 Scope and same-day collection comparison | Follow-up required: durable collection identity, selection of comparable scoped history and legacy history compatibility. |
| 04 Telemetry duplication and attempt counts | Follow-up required: shared recorder and consistent persist/merge contract. |
| 05 Phase1 fatal / Phase3 expected range | Follow-up required: define fatal input boundary and retained partial-aggregate range semantics before changing validation policy. |
| 06 Malformed numeric HTML references and oversized prices | Fixed: invalid Unicode code points are retained as text; out-of-Postgres-integer-range rounded prices are rejected. Regression uses original reproductions. |
| 07 Even-count median | Fixed: shared median implementation used by web basis selection and collector; original basis reproduction and shared median unit tests. |
| 08 Search busy/duplicate calculations | Already addressed by usePriceSearch.ts, PriceSearchInput.tsx, and home.spec.ts (latest-query result handling). |

## Verification

Local pnpm test, pnpm typecheck and web lint:fsd passed; collector 63 tests, shared 6 tests. CLI tests use fixture-only mock connection, not any live database. No production database, deployment, or baseline acceptance was touched.
