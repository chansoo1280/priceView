/** Public read API (docs/specs/002-openapi). Cached until the weekly /api/revalidate. */
import { itemDistrictsResponse } from "@/entities/price/index.server";

export const revalidate = false;
export const dynamicParams = true;

/** Made on first request, then cached. */
export function generateStaticParams(): { itemId: string }[] {
  return [];
}

export async function GET(_request: Request, { params }: { params: Promise<{ itemId: string }> }) {
  return itemDistrictsResponse((await params).itemId);
}
