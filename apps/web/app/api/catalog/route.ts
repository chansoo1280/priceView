/** Public read API (docs/specs/002-openapi). Cached until the weekly /api/revalidate. */
import { catalogResponse } from "@/entities/price/index.server";

// Public testing uses bounded ISR without collector credentials.
export const revalidate = 21600;

export const GET = () => catalogResponse();
