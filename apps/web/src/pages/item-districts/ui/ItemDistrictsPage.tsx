import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { basisText } from "@/entities/price";
import { getBasis, getCatalogItem, getItemByDistricts, getNames } from "@/entities/price/index.server";
import { getDictionary, languageAlternates, type Lang } from "@/shared/i18n";
import { BackButton } from "@/shared/ui/back-button";
import { Header } from "@/shared/ui/header";
import { DistrictPriceList, DistrictPriceListFromUrl } from "./DistrictPriceList";

type Params = { itemId: string };

function validItemId(itemId: string): number | undefined {
  const id = Number(itemId);
  return Number.isInteger(id) && id > 0 ? id : undefined;
}

export function itemDistrictsMetadata(lang: Lang) {
  return async ({ params }: { params: Promise<Params> }): Promise<Metadata> => {
    const { itemId } = await params;
    const id = validItemId(itemId);
    const item = id === undefined ? undefined : await getCatalogItem(id);
    if (!item) return {};
    const names = await getNames(lang);
    return {
      title: getDictionary(lang).meta.itemDistrictsTitle(names.item(item.id, item.name)),
      alternates: languageAlternates(lang, `/items/${itemId}/districts`),
    };
  };
}

/** 품목 구별 가격 `/items/[itemId]/districts`, `/en/items/[itemId]/districts`. */
export async function ItemDistrictsPage({ params, lang }: { params: Promise<Params>; lang: Lang }) {
  const id = validItemId((await params).itemId);
  const data = id === undefined ? undefined : await getItemByDistricts(id);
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
