"use client";
import { useFavorites } from "../model/useFavorites";
import { useI18n } from "@/shared/i18n";
import { IconButton } from "@/shared/ui/icon-button";

export function FavoriteButton({ slug }: { slug: string }) {
  const { t } = useI18n();
  const [favorites, toggle] = useFavorites();
  const on = favorites.includes(slug);
  return (
    <IconButton
      icon={on ? "/icons/favorite-active.svg" : "/icons/favorite.svg"}
      label={on ? t.group.favoriteRemove : t.group.favoriteAdd}
      pressed={on}
      onClick={() => toggle(slug)}
    />
  );
}
