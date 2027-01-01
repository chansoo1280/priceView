import { DISTRICTS } from "@priceview/shared/districts";
import { homeMetadata, HomePage } from "@/pages/home";

// Public testing uses bounded ISR without collector credentials.
export const revalidate = 21600;
export const dynamicParams = true;

/** All 26 homes (25 districts + 서울 전체) are built ahead. */
export function generateStaticParams(): { gu: string }[] {
  return DISTRICTS.map((d) => ({ gu: d.slug }));
}

export const generateMetadata = homeMetadata("ja");

export default function Page({ params }: { params: Promise<{ gu: string }> }) {
  return <HomePage params={params} lang="ja" />;
}
