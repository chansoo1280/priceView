/** Public read API (docs/specs/002-openapi). Cached until the weekly /api/revalidate. */
import { DISTRICTS } from "@priceview/shared/districts";
import { homeResponse } from "@/entities/price/index.server";

// Public testing uses bounded ISR without collector credentials.
export const revalidate = 21600;
export const dynamicParams = true;

/** All 26 summaries are built ahead, like the home pages. */
export function generateStaticParams(): { gu: string }[] {
  return DISTRICTS.map((d) => ({ gu: d.slug }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ gu: string }> }) {
  return homeResponse((await params).gu);
}
