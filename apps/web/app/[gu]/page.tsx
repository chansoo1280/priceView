import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { basisText } from "@/components/BasisLabel";
import { CategoryBrowser } from "@/components/CategoryBrowser";
import { DistrictPicker } from "@/components/DistrictPicker";
import { IconButton } from "@/components/IconButton";
import h from "@/components/MainHeader.module.scss";
import { MoversList } from "@/components/MoversList";
import { RememberDistrict } from "@/components/RememberDistrict";
import { DISTRICTS, districtBySlug } from "@/lib/districts";
import { getBasis, getCatalog, getHome } from "@/lib/queries";
import s from "./home.module.scss";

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
  const [home, basis, { categories }] = await Promise.all([getHome(gu), getBasis(), getCatalog()]);

  return (
    <>
      <RememberDistrict gu={gu} />
      <header className={h.header}>
        <div className={h.top}>
          <h1 className={h.title}>우리 동네 물가</h1>
          <IconButton icon="/icons/setting.svg" label="설정" href="/settings" />
        </div>
        <DistrictPicker current={gu} suffix="" saveAsHome />
        <p className={h.basis}>{basisText(basis)} · 직전 4주 대비</p>
        <p className={h.summary}>
          오른 품목 <span className={h.up}>{home.up}개</span> · 내린 품목 <span className={h.down}>{home.down}개</span>
        </p>
      </header>
      <main>
        <div className={s.movers}>
          <MoversList gu={gu} title="많이 내린 품목" movers={home.fallers} />
          <MoversList gu={gu} title="많이 오른 품목" movers={home.risers} />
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
