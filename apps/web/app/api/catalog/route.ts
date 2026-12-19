/** Public read API (docs/specs/002-openapi). Cached until the weekly /api/revalidate. */
import { catalogResponse } from "@/entities/price/index.server";

export const revalidate = false;

export const GET = () => catalogResponse();
