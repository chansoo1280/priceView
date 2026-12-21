import { startMetadata } from "@/pages/start";

export const metadata = startMetadata("ja");

/** `/ja`: go to the saved 우리 동네, or pick one (web-plan 1-1). Static; the redirect runs in the browser. */
export { StartPage as default } from "@/pages/start";
