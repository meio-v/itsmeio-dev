import Link from "next/link";
import "@fontsource/redaction-20/400-italic.css";
import { currentlyPlayingContent } from "@/content/currently-playing";
import type { CurrentlyPlayingContent } from "@/lib/currently-playing";
import { BlogNav, Ticker } from "./_components/BlogNav";
import { Cover, Sprites, Wallpaper } from "./_components/BlogArt";
import { DrawIn } from "./_components/DrawIn";
import { Sprite } from "./_components/icons";
import { SquishTile } from "./_components/SquishTile";
import styles from "./blog.module.css";

// Decision 59 · A, Mall Original with masthead 2, Tomato & Cobalt.
export default function BlogLayout({ children }: { children: React.ReactNode }) {
  const content: CurrentlyPlayingContent = currentlyPlayingContent;
  const playing = content.current?.title ?? "Between games";
  return (
    <div className={styles.page} id="top">
      <Wallpaper />
      <Sprites />
      <div className={styles.sheet}>
        <header>
          <Cover />
          <div className={styles.ribbon}>
            <b>Meio’s Site</b>
            <span aria-hidden="true">»</span>
            <Ticker />
            <span className={styles.stars} aria-hidden="true">★ ★ ★</span>
          </div>
        </header>

        <div className={styles.content}>
          <aside className={styles.rail}>
            <h2 className={styles.profileHead}>
              Profile <span lang="ja">プロフィール</span>
            </h2>
            <div className={styles.profile}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className={styles.portrait}
                src="/blog/meio-128.webp"
                srcSet="/blog/meio-80.webp 80w, /blog/meio-128.webp 128w, /blog/meio-160.webp 160w, /blog/meio-256.webp 256w"
                sizes="(max-width: 670px) 80px, 128px"
                width={128}
                height={128}
                alt="Meio with dark curls and glasses"
              />
              <div className={styles.profileCopy}>
                <b>Meio</b>
                <p>
                  Developer, husband,
                  <br />
                  cat dad of 5.
                </p>
              </div>
            </div>
            <BlogNav />
            <section className={styles.now} aria-labelledby="blog-now">
              <h2 id="blog-now" className={styles.bar}>
                Currently <span lang="ja">いま</span>
              </h2>
              <dl>
                <dt><Sprite name="pad" />Playing</dt>
                <dd>{playing}</dd>
                <dt><Sprite name="note" />Listening to</dt>
                <dd>Nothing queued</dd>
              </dl>
            </section>
            <SquishTile />
            <Link href="/" className={styles.arcade}>
              <Sprite name="cab" />
              <span>▶ Back to <strong>the arcade</strong></span>
            </Link>
          </aside>

          <main className={styles.main}>
            {/* Shell, not page: the tail reaches the portrait even while the column draws in. */}
            <details className={styles.hello}>
              <summary>
                <b>Hey! How are you?</b>
                <span className={styles.wish}>I hope you’re having a great day.</span>
                <span className={styles.more}>more »</span>
                <span className={styles.less}>« less</span>
              </summary>
              <p>
                Welcome to my website. It has things I like—mostly games, tech, passing hobbies, and personal
                stuff. If you like those things, I recommend looking around.
              </p>
            </details>
            <DrawIn className={styles.journal}>{children}</DrawIn>
          </main>
        </div>

        <footer className={styles.footer}>
          <span>© Meio · itsmeio.dev</span>
          <a href="#top">Back to top ↑</a>
        </footer>
      </div>
    </div>
  );
}
