/**
 * Everything the pages read from Neon (docs/web-plan.md 2), split by job:
 * db (connection, SQL helpers) · basis (current week) · catalog (groups, ids) ·
 * stats (window averages SQL) · pages (per-screen data). Calculations are in lib/compute,
 * rule values in lib/rules, shared types in lib/types. Server only.
 */
export { getBasis } from "./basis";
export { getCatalog, getGroup } from "./catalog";
export { getSeoulCpi } from "./cpi";
export { getGroupDetail, getHome, getItemByDistricts } from "./pages";
