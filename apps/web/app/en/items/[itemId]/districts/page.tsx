import { itemDistrictsMetadata, ItemDistrictsPage } from "@/pages/item-districts";

// Public testing uses bounded ISR without collector credentials.
export const revalidate = 21600;
export const dynamicParams = true;

/** Made on first visit, then cached until the next revalidate. */
export function generateStaticParams(): { itemId: string }[] {
  return [];
}

export const generateMetadata = itemDistrictsMetadata("en");

export default function Page({ params }: { params: Promise<{ itemId: string }> }) {
  return <ItemDistrictsPage params={params} lang="en" />;
}
