import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CategoryBrowser } from "@/components/CategoryBrowser";
import { CpiLine } from "@/components/CpiLine";
import { DistrictPicker } from "@/components/DistrictPicker";
import { IconButton } from "@/shared/ui/icon-button";
import { MoversList } from "@/components/MoversList";
import { RememberDistrict } from "@/components/RememberDistrict";
import { PriceSearchSection } from "@/features/price-search";
import { DISTRICTS, districtBySlug } from "@/shared/lib/districts";
import { basisText } from "@/shared/lib/format";
import { getBasis, getCatalog, getHome, getSeoulCpi } from "@/entities/price";
import { WINDOW_WEEKS } from "@/shared/lib/rules";

type Params = { gu: string };

export const revalidate = false;
export const dynamicParams = true;

/** All 26 homes (25 districts + 서울 전체) are built ahead. */
export function generateStaticParams(): Params[] {
  return DISTRICTS.map((d) => ({ gu: d.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const district = districtBySlug((await params).gu);
  return district ? { title: `${district.name} 물가` } : {};
}

export default async function HomePage({ params }: { params: Promise<Params> }) {
  const { gu } = await params;
  const district = districtBySlug(gu);
  if (!district) notFound();
  const [home, basis, { categories, groups }, cpi] = await Promise.all([
    getHome(gu),
    getBasis(),
    getCatalog(),
    getSeoulCpi(),
  ]);
  const searchItems = groups.flatMap((g) =>
    g.items.map((i) => ({ id: i.id, name: i.name, groupSlug: g.slug, groupName: g.name })),
  );

  return (
    <>
      <RememberDistrict gu={gu} />
      <header className="relative flex flex-col gap-3 rounded-b-sheet bg-surface px-5 pt-[calc(18px+var(--sat))] pb-5 shadow-bar">
        <div className="flex items-center justify-between">
          <h1 className="text-22 font-extrabold text-ink-strong">우리 동네 물가</h1>
          <IconButton icon="/icons/setting.svg" label="설정" href="/settings" />
        </div>
        <DistrictPicker current={gu} suffix="" saveAsHome />
        <PriceSearchSection gu={gu} items={searchItems} />
        <p className="text-13 text-muted">{basisText(basis)} · 직전 {WINDOW_WEEKS}주 대비</p>
        <p className="text-17 font-semibold">
          오른 품목 <span className="text-up">{home.up}개</span> · 내린 품목 <span className="text-down">{home.down}개</span>
        </p>
        <CpiLine cpi={cpi} />
      </header>
      <main>
        <div className="grid gap-4 px-5 pt-5 pb-1">
          <MoversList gu={gu} title="지금 싼 품목 · 평소 대비" movers={home.cheap} />
          <MoversList gu={gu} title="지금 비싼 품목 · 평소 대비" movers={home.pricey} />
        </div>
        <CategoryBrowser
          gu={gu}
          categories={categories.map((c) => ({
            key: c.key,
            name: c.name,
            groups: c.groups.map((g) => ({ slug: g.slug, name: g.name, icon: g.icon })),
          }))}
        />
      </main>
    </>
  );
}
