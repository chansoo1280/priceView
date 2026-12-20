/** Public read API (docs/specs/002-openapi). Cached until the weekly /api/revalidate. */
import { cpiResponse } from "@/entities/price/index.server";

export const revalidate = false;

export const GET = () => cpiResponse();
