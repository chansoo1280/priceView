import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { districtBySlug } from "@priceview/shared/districts";
import { basisText } from "@/entities/price";
import { getBasis, getCatalog, getGroupDetail, getNames } from "@/entities/price/index.server";
import { DistrictPicker } from "@/features/district-select";
import { FavoriteButton } from "@/features/favorite";
import { getDictionary, languageAlternates, localePath, type Lang } from "@/shared/i18n";
import { Header } from "@/shared/ui/header";
import { IconButton } from "@/shared/ui/icon-button";
import { GroupView } from "./GroupView";

type Params = { gu: string; group: string };

export function groupMetadata(lang: Lang) {
  return async ({ params }: { params: Promise<Params> }): Promise<Metadata> => {
    const { gu, group } = await params;
    const district = districtBySlug(gu);
    const detail = district ? (await getCatalog()).groups.find((g) => g.slug === group) : undefined;
    if (!detail || !district) return {};
    const names = await getNames(lang);
    return {
      title: getDictionary(lang).meta.groupTitle(names.district(gu), names.group(detail.slug, detail.name)),
      alternates: languageAlternates(lang, `/${gu}/${group}`),
    };
  };
}

/** 품목군 화면 `/[gu]/[group]`, `/en/[gu]/[group]`. */
export async function GroupPage({ params, lang }: { params: Promise<Params>; lang: Lang }) {
  const { gu, group } = await params;
  if (!districtBySlug(gu)) notFound();
  const [detail, basis, names] = await Promise.all([getGroupDetail(gu, group), getBasis(), getNames(lang)]);
  if (!detail) notFound();
  const t = getDictionary(lang);

  return (
    <>
      <Header
        title={names.group(detail.group.slug, detail.group.name)}
        left={<IconButton icon="/icons/back.svg" label={t.common.backHome} href={localePath(lang, `/${gu}`)} />}
        right={<FavoriteButton slug={detail.group.slug} />}
      />
      <main>
        <GroupView
          gu={gu}
          items={detail.items.map((i) => ({ ...i, name: names.item(i.id, i.name) }))}
          partialMonth={detail.partialMonth}
          basis={basisText(basis, lang)}
          picker={<DistrictPicker current={gu} suffix={`/${group}`} />}
        />
      </main>
    </>
  );
}
