import s from "./GroupIcon.module.scss";

/**
 * Group icon (web-plan 1-3): the 4 legacy SVGs for meat and egg, Fluent Emoji flat SVGs
 * (MIT, public/icons/groups) for every other group, so all devices show the same picture.
 */
export function GroupIcon({ icon, size = 72 }: { icon: string; size?: number }) {
  return <img src={icon} alt="" width={size} height={size} className={s.img} />;
}
