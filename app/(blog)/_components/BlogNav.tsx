"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArchiveIcon, DevlogIcon, GamesIcon, WorkIcon } from "./icons";
import styles from "../blog.module.css";

const links = [
  { href: "/work", label: "Work", Icon: WorkIcon },
  { href: "/devlog", label: "Devlog", Icon: DevlogIcon },
  { href: "/games", label: "Games", Icon: GamesIcon },
  { href: "/archive", label: "Archive", Icon: ArchiveIcon },
];

export function BlogNav() {
  const pathname = usePathname();
  const active = pathname.startsWith("/posts/") ? "/devlog" : pathname;
  return (
    <nav className={styles.nav} aria-label="Blog">
      {links.map(({ href, label, Icon }) => (
        <Link key={href} href={href} aria-current={active === href ? "page" : undefined}>
          <Icon className={styles.navIcon} />
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}
