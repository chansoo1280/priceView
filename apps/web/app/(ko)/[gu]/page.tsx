import { DISTRICTS } from "@priceview/shared/districts";

export const revalidate = false;
export const dynamicParams = true;

/** All 26 homes (25 districts + 서울 전체) are built ahead. */
export function generateStaticParams(): { gu: string }[] {
  return DISTRICTS.map((d) => ({ gu: d.slug }));
}

export { generateMetadata, HomePage as default } from "@/pages/home";
