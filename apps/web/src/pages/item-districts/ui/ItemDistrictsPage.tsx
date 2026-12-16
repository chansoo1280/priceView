import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { basisText } from "@/entities/price";
import { getBasis, getItemByDistricts } from "@/entities/price/index.server";
import { BackButton } from "@/shared/ui/back-button";
import { Header } from "@/shared/ui/header";
import { DistrictPriceList } from "./DistrictPriceList";

type Params = { itemId: string };

async function load(itemId: string) {
  const id = Number(itemId);
  return Number.isInteger(id) && id > 0 ? getItemByDistricts(id) : undefined;
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const data = await load((await params).itemId);
  return data ? { title: `${data.item.name} 구별 가격` } : {};
}

/** 품목 구별 가격 `/items/[itemId]/districts`. */
export async function ItemDistrictsPage({ params }: { params: Promise<Params> }) {
  const data = await load((await params).itemId);
  if (!data) notFound();
  const basis = await getBasis();
  return (
    <>
      <Header title={data.item.name} left={<BackButton suffix={`/${data.item.groupSlug}`} />} />
      <main>
        <DistrictPriceList rows={data.rows} groupSlug={data.item.groupSlug} basis={basisText(basis)} />
      </main>
    </>
  );
}
