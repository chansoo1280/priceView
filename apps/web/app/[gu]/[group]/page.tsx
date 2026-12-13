import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DistrictPicker } from "@/components/DistrictPicker";
import { FavoriteButton } from "@/components/FavoriteButton";
import { GroupView } from "@/components/GroupView";
import { Header } from "@/components/Header";
import { IconButton } from "@/shared/ui/icon-button";
import { districtBySlug, SEOUL } from "@/shared/lib/districts";
import { basisText } from "@/shared/lib/format";
import { getBasis, getCatalog, getGroupDetail } from "@/entities/price";

type Params = { gu: string; group: string };

// Static, regenerated only by /api/revalidate after each weekly collection (web-plan 2-3).
export const revalidate = false;
export const dynamicParams = true;

/** Build only Seoul-wide group pages; district pages are made on first visit. */
export async function generateStaticParams(): Promise<Params[]> {
  const { groups } = await getCatalog();
  return groups.map((g) => ({ gu: SEOUL, group: g.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { gu, group } = await params;
  const district = districtBySlug(gu);
  const detail = district ? (await getCatalog()).groups.find((g) => g.slug === group) : undefined;
  return detail && district ? { title: `${district.name} ${detail.name} 가격` } : {};
}

export default async function GroupPage({ params }: { params: Promise<Params> }) {
  const { gu, group } = await params;
  if (!districtBySlug(gu)) notFound();
  const [detail, basis] = await Promise.all([getGroupDetail(gu, group), getBasis()]);
  if (!detail) notFound();

  return (
    <>
      <Header
        title={detail.group.name}
        left={<IconButton icon="/icons/back.svg" label="홈으로" href={`/${gu}`} />}
        right={<FavoriteButton slug={detail.group.slug} />}
      />
      <main>
        <GroupView
          gu={gu}
          items={detail.items}
          partialMonth={detail.partialMonth}
          basis={basisText(basis)}
          picker={<DistrictPicker current={gu} suffix={`/${group}`} />}
        />
      </main>
    </>
  );
}
