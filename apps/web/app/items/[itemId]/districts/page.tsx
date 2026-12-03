import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackButton } from "@/components/BackButton";
import { basisText } from "@/components/BasisLabel";
import { DistrictPriceList } from "@/components/DistrictPriceList";
import { Header } from "@/components/Header";
import { getBasis, getItemByDistricts } from "@/lib/queries";

type Params = { itemId: string };

export const revalidate = false;
export const dynamicParams = true;

/** Made on first visit, then cached until the next revalidate. */
export function generateStaticParams(): Params[] {
  return [];
}

async function load(itemId: string) {
  const id = Number(itemId);
  return Number.isInteger(id) && id > 0 ? getItemByDistricts(id) : undefined;
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const data = await load((await params).itemId);
  return data ? { title: `${data.item.name} 구별 가격` } : {};
}

export default async function ItemDistrictsPage({ params }: { params: Promise<Params> }) {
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
