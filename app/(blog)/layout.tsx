import Link from "next/link";
import "@fontsource/dotgothic16/400.css";
import { currentlyPlayingContent } from "@/content/currently-playing";
import type { CurrentlyPlayingContent } from "@/lib/currently-playing";
import { BlogNav } from "./_components/BlogNav";
import { DrawIn } from "./_components/DrawIn";
import { GamesIcon, NoteIcon } from "./_components/icons";
import { SquishTile } from "./_components/SquishTile";
import styles from "./blog.module.css";

export default function BlogLayout({ children }: { children: React.ReactNode }) {
  const content: CurrentlyPlayingContent = currentlyPlayingContent;
  const playing = content.current?.title ?? "Between games";
  return (
    <div className={styles.page}>
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:ital,wght@0,400;0,600;0,700;1,400&display=swap"
        precedence="default"
      />
      <div className={styles.sheet} id="top">
        <header className={styles.masthead}>
          <Link href="/blog" className={styles.wordmark}>
            ITSMEIO<span>.</span>DEV
          </Link>
          <p className={styles.tagline}>
            it&apos;s meio the dev<span className={styles.cursor} aria-hidden="true">█</span>
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={styles.goggles} src="/goggles.png" alt="" />
        </header>

        <div className={styles.grid}>
          <section className={styles.profile} aria-label="Profile">
            <h2 className={styles.legend}>Profile</h2>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className={styles.avatar} src="/me.png" alt="Meio" width={84} height={84} />
            <div>
              <p className={styles.name}>Meio</p>
              <p className={styles.bio}>Developer, husband, cat dad of 5.</p>
            </div>
          </section>

          <BlogNav />

          <DrawIn className={styles.content}>{children}</DrawIn>

          <section className={styles.currently} aria-label="Currently">
            <h2 className={styles.legend}>Currently</h2>
            <div className={styles.activity}>
              <GamesIcon className={styles.activityIcon} />
              <p><strong>Playing</strong><span>{playing}</span></p>
            </div>
            <div className={styles.activity}>
              <NoteIcon className={styles.activityIcon} />
              <p><strong>Listening to</strong><span>Nothing queued</span></p>
            </div>
          </section>

          <div className={styles.catSlot}>
            <SquishTile />
          </div>

          <Link href="/" className={styles.arcade}>
            <span className={styles.arcadeArrow} aria-hidden="true">▶</span>
            <span>Back to the arcade</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/mall/cabinet/cabinet-c.png" alt="" />
          </Link>
        </div>

        <footer className={styles.footer}>
          <span>itsmeio.dev</span>
          <a href="#top">Back to top</a>
        </footer>
      </div>
    </div>
  );
}
