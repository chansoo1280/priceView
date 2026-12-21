import { itemDistrictsMetadata, ItemDistrictsPage } from "@/pages/item-districts";

export const revalidate = false;
export const dynamicParams = true;

/** Made on first visit, then cached until the next revalidate. */
export function generateStaticParams(): { itemId: string }[] {
  return [];
}

export const generateMetadata = itemDistrictsMetadata("ko");

export default function Page({ params }: { params: Promise<{ itemId: string }> }) {
  return <ItemDistrictsPage params={params} lang="ko" />;
}
