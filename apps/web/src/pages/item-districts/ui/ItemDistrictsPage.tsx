import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { basisText } from "@/entities/price";
import { getBasis, getItemByDistricts, getNames } from "@/entities/price/index.server";
import { getDictionary, languageAlternates, type Lang } from "@/shared/i18n";
import { BackButton } from "@/shared/ui/back-button";
import { Header } from "@/shared/ui/header";
import { DistrictPriceList, DistrictPriceListFromUrl } from "./DistrictPriceList";

type Params = { itemId: string };

async function load(itemId: string) {
  const id = Number(itemId);
  return Number.isInteger(id) && id > 0 ? getItemByDistricts(id) : undefined;
}

export function itemDistrictsMetadata(lang: Lang) {
  return async ({ params }: { params: Promise<Params> }): Promise<Metadata> => {
    const { itemId } = await params;
    const data = await load(itemId);
    if (!data) return {};
    const names = await getNames(lang);
    return {
      title: getDictionary(lang).meta.itemDistrictsTitle(names.item(data.item.id, data.item.name)),
      alternates: languageAlternates(lang, `/items/${itemId}/districts`),
    };
  };
}

/** 품목 구별 가격 `/items/[itemId]/districts`, `/en/items/[itemId]/districts`. */
export async function ItemDistrictsPage({ params, lang }: { params: Promise<Params>; lang: Lang }) {
  const data = await load((await params).itemId);
  if (!data) notFound();
  const [basis, names] = await Promise.all([getBasis(), getNames(lang)]);
  const rows = data.rows.map((r) => ({ ...r, name: names.district(r.slug, r.name) }));
  return (
    <>
      <Header title={names.item(data.item.id, data.item.name)} left={<BackButton suffix={`/${data.item.groupSlug}`} districtQueryParam="gu" />} />
      <main>
        <Suspense fallback={<DistrictPriceList rows={rows} groupSlug={data.item.groupSlug} basis={basisText(basis, lang)} />}>
          <DistrictPriceListFromUrl rows={rows} groupSlug={data.item.groupSlug} basis={basisText(basis, lang)} />
        </Suspense>
      </main>
    </>
  );
}
