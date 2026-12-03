import s from "./GroupIcon.module.scss";

/** Group icon: legacy SVG when the icon is a path, otherwise a large emoji (web-plan 1-3). */
export function GroupIcon({ icon, size = 72 }: { icon: string; size?: number }) {
  if (icon.startsWith("/")) {
    return <img src={icon} alt="" width={size} height={size} className={s.img} />;
  }
  return (
    <span className={s.emoji} style={{ fontSize: size * 0.72, height: size }} aria-hidden>
      {icon}
    </span>
  );
}
