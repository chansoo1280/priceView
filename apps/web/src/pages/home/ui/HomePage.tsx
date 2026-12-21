import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { districtBySlug } from "@priceview/shared/districts";
import { basisText, WINDOW_WEEKS } from "@/entities/price";
import { getBasis, getCatalog, getHome, getNames, getSeoulCpi } from "@/entities/price/index.server";
import { DistrictPicker, RememberDistrict } from "@/features/district-select";
import { getDictionary, languageAlternates, localePath, type Lang } from "@/shared/i18n";
import { IconButton } from "@/shared/ui/icon-button";
import { CategoryBrowser } from "./CategoryBrowser";
import { CpiLine } from "./CpiLine";
import { MoversList } from "./MoversList";
import { PriceSearchSection } from "./PriceSearchSection";

type Params = { gu: string };
type Props = { params: Promise<Params>; lang: Lang };

export function homeMetadata(lang: Lang) {
  return async ({ params }: { params: Promise<Params> }): Promise<Metadata> => {
    const { gu } = await params;
    const district = districtBySlug(gu);
    if (!district) return {};
    const names = await getNames(lang);
    return {
      title: getDictionary(lang).meta.homeTitle(names.district(gu)),
      alternates: languageAlternates(lang, `/${gu}`),
    };
  };
}

/** 우리 동네 홈 `/[gu]`, `/en/[gu]`. */
export async function HomePage({ params, lang }: Props) {
  const { gu } = await params;
  const district = districtBySlug(gu);
  if (!district) notFound();
  const t = getDictionary(lang);
  const [home, basis, { categories, groups }, cpi, names] = await Promise.all([
    getHome(gu),
    getBasis(),
    getCatalog(),
    getSeoulCpi(),
    getNames(lang),
  ]);
  const searchItems = groups.flatMap((g) =>
    g.items.map((i) => ({
      id: i.id,
      name: names.item(i.id, i.name),
      // Korean names stay searchable on English screens (spec 007 FR-09).
      altName: lang === "ko" ? "" : `${i.name} ${g.name}`,
      groupSlug: g.slug,
      groupName: names.group(g.slug, g.name),
    })),
  );
  const movers = (list: typeof home.cheap) => list.map((m) => ({ ...m, name: names.item(m.itemId, m.name) }));

  return (
    <>
      <RememberDistrict gu={gu} />
      <header className="relative flex flex-col gap-3 rounded-b-sheet bg-surface px-5 pt-[calc(18px+var(--sat))] pb-5 shadow-bar">
        <div className="flex items-center justify-between">
          <h1 className="text-22 font-extrabold text-ink-strong">{t.home.title}</h1>
          <IconButton icon="/icons/setting.svg" label={t.common.settings} href={localePath(lang, "/settings")} />
        </div>
        <DistrictPicker current={gu} suffix="" saveAsHome />
        <PriceSearchSection gu={gu} items={searchItems} />
        <p className="text-13 text-muted">
          {basisText(basis, lang)} · {t.home.sinceLast(WINDOW_WEEKS)}
        </p>
        <p className="text-17 font-semibold">
          {t.home.upLabel} <span className="text-up">{t.home.count(home.up)}</span> · {t.home.downLabel}{" "}
          <span className="text-down">{t.home.count(home.down)}</span>
        </p>
        <CpiLine cpi={cpi} lang={lang} />
      </header>
      <main>
        <div className="grid gap-4 px-5 pt-5 pb-1">
          <MoversList gu={gu} lang={lang} title={t.home.cheapNow} movers={movers(home.cheap)} />
          <MoversList gu={gu} lang={lang} title={t.home.priceyNow} movers={movers(home.pricey)} />
        </div>
        <CategoryBrowser
          gu={gu}
          categories={categories.map((c) => ({
            key: c.key,
            name: names.category(c.key, c.name),
            groups: c.groups.map((g) => ({ slug: g.slug, name: names.group(g.slug, g.name), icon: g.icon })),
          }))}
        />
      </main>
    </>
  );
}
