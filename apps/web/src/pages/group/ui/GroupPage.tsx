import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { districtBySlug } from "@priceview/shared/districts";
import { basisText } from "@/entities/price";
import { getBasis, getCatalog, getGroupDetail } from "@/entities/price/index.server";
import { DistrictPicker } from "@/features/district-select";
import { FavoriteButton } from "@/features/favorite";
import { Header } from "@/shared/ui/header";
import { IconButton } from "@/shared/ui/icon-button";
import { GroupView } from "./GroupView";

type Params = { gu: string; group: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { gu, group } = await params;
  const district = districtBySlug(gu);
  const detail = district ? (await getCatalog()).groups.find((g) => g.slug === group) : undefined;
  return detail && district ? { title: `${district.name} ${detail.name} 가격` } : {};
}

/** 품목군 화면 `/[gu]/[group]`. */
export async function GroupPage({ params }: { params: Promise<Params> }) {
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
