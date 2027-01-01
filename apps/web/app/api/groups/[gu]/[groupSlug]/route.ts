/** Public read API (docs/specs/002-openapi). Cached until the weekly /api/revalidate. */
import { groupResponse } from "@/entities/price/index.server";

// Public testing uses bounded ISR without collector credentials.
export const revalidate = 21600;
export const dynamicParams = true;

/** Made on first request, then cached. */
export function generateStaticParams(): { gu: string; groupSlug: string }[] {
  return [];
}

export async function GET(_request: Request, { params }: { params: Promise<{ gu: string; groupSlug: string }> }) {
  const { gu, groupSlug } = await params;
  return groupResponse(gu, groupSlug);
}
