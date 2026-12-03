"use client";
import { useFavorites } from "@/lib/storage";
import { IconButton } from "./IconButton";

export function FavoriteButton({ slug }: { slug: string }) {
  const [favorites, toggle] = useFavorites();
  const on = favorites.includes(slug);
  return (
    <IconButton
      icon={on ? "/icons/favorite-active.svg" : "/icons/favorite.svg"}
      label={on ? "즐겨찾기에서 빼기" : "즐겨찾기에 추가"}
      pressed={on}
      onClick={() => toggle(slug)}
    />
  );
}
