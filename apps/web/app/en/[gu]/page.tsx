import { DISTRICTS } from "@priceview/shared/districts";
import { homeMetadata, HomePage } from "@/pages/home";

export const revalidate = false;
export const dynamicParams = true;

/** All 26 homes (25 districts + 서울 전체) are built ahead. */
export function generateStaticParams(): { gu: string }[] {
  return DISTRICTS.map((d) => ({ gu: d.slug }));
}

export const generateMetadata = homeMetadata("en");

export default function Page({ params }: { params: Promise<{ gu: string }> }) {
  return <HomePage params={params} lang="en" />;
}
