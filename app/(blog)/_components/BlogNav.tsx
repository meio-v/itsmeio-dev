"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sprite, type SpriteName } from "./icons";
import styles from "../blog.module.css";

export const sections: { href: string; label: string; ja: string; icon: SpriteName }[] = [
  { href: "/work", label: "Work", ja: "仕事", icon: "case" },
  { href: "/devlog", label: "Devlog", ja: "開発日誌", icon: "book" },
  { href: "/games", label: "Games", ja: "ゲーム", icon: "pad" },
  { href: "/archive", label: "Archive", ja: "過去ログ", icon: "folder" },
];

function useSection() {
  const pathname = usePathname();
  return pathname.startsWith("/posts/") ? "/devlog" : pathname;
}

export function BlogNav() {
  const active = useSection();
  return (
    <nav className={styles.nav} aria-label="Sections">
      {sections.map(({ href, label, ja, icon }) => (
        <Link key={href} href={href} aria-current={active === href ? "page" : undefined}>
          <Sprite name={icon} />
          <b>{label}</b>
          <span lang="ja">{ja}</span>
        </Link>
      ))}
    </nav>
  );
}

/** The ribbon's breadcrumb: Meio’s Site » the current section. */
export function Ticker() {
  const active = useSection();
  return <span className={styles.ticker}>{sections.find((s) => s.href === active)?.label ?? "Home"}</span>;
}
