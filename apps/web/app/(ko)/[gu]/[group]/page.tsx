import { SEOUL } from "@priceview/shared/districts";
import { getCatalog } from "@/entities/price/index.server";
import { groupMetadata, GroupPage } from "@/pages/group";

// Static, regenerated only by /api/revalidate after each weekly collection (web-plan 2-3).
// Public testing uses bounded ISR without collector credentials.
export const revalidate = 21600;
export const dynamicParams = true;

/** Build only Seoul-wide group pages; district pages are made on first visit. */
export async function generateStaticParams(): Promise<{ gu: string; group: string }[]> {
  const { groups } = await getCatalog();
  return groups.map((g) => ({ gu: SEOUL, group: g.slug }));
}

export const generateMetadata = groupMetadata("ko");

export default function Page({ params }: { params: Promise<{ gu: string; group: string }> }) {
  return <GroupPage params={params} lang="ko" />;
}
