export const revalidate = false;
export const dynamicParams = true;

/** Made on first visit, then cached until the next revalidate. */
export function generateStaticParams(): { itemId: string }[] {
  return [];
}

export { generateMetadata, ItemDistrictsPage as default } from "@/pages/item-districts";
