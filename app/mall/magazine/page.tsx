import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import "@fontsource/bricolage-grotesque/500.css";
import "@fontsource/bricolage-grotesque/700.css";
import "@fontsource/bricolage-grotesque/800.css";
import "@fontsource/dotgothic16/400.css";
import "@fontsource/goldman/700.css";
import "@fontsource/redaction-20/400-italic.css";

import { currentlyPlayingContent } from "@/content/currently-playing";
import { bio, linkedIn, PROJECTS, rolesPendingConfirmation } from "@/content/work";
import { isMallEnabled } from "@/lib/mall-feature";
import { getAllPosts } from "@/lib/posts";
import mall from "../mall.module.css";
import styles from "./magazine.module.css";
import { Games } from "./Games";

export const dynamic = "force-dynamic";
export const metadata = { title: "It’s Meio.(The)Dev — Magazine" };

const postDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});

function Devlog() {
  return (
    <section className={styles.cover} id="devlog">
      <div className={`${styles.wrap} ${styles.lead}`}>
        <div className={styles.mast}>
          <span className={styles.tag} aria-hidden="true">03</span>
          <h2><span>Dev</span>log</h2>
        </div>
        <figure className={styles.art} aria-hidden="true">
          <Image unoptimized className={styles.film} alt="" width={232} height={489} src="/mall/stickers/doodles/moped-photo-strip.png" />
          <Image unoptimized className={styles.scooter} alt="" width={768} height={702} src="/mall/stickers/moped.png" />
        </figure>
        <div className={styles.posts}>
          {getAllPosts().map(post => {
            const date = post.date.replaceAll(".", "-");
            return (
              <Link className={styles.post} href={`/posts/${post.slug}#from-mall`} key={post.slug}>
                <div className={styles.date}>
                  {date && <><time dateTime={date}>{postDate.format(new Date(date))}</time> · </>}
                  {post.readingTime}
                </div>
                <h3>{post.title}</h3>
                <span className={styles.arrow} aria-hidden="true">→</span>
                <p>{post.excerpt}</p>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Work() {
  return (
    <section className={styles.work} id="work">
      <div className={`${styles.wrap} ${styles.spread}`}>
        <div className={styles.intro}>
          <h2>Work</h2>
          <Image unoptimized className={styles.star} alt="" width={333} height={380} src="/mall/stickers/doodles/peace-star.png" />
          <p>{bio}</p>
        </div>
        <div className={styles.projects}>
          {rolesPendingConfirmation.map(role => (
            <article key={`${role.dates}-${role.company}`} className={styles.role}>
              <span>{role.dates}</span>
              <div>
                <h3>{role.title} · {role.company}</h3>
                <p>{role.outcome}</p>
              </div>
            </article>
          ))}
          {PROJECTS.map(project => project.spotlight && (
            <article key={project.title}>
              <h3>{project.title}</h3>
              <p>{project.spotlight}</p>
            </article>
          ))}
        </div>
        <a className={styles.linkedin} href={linkedIn}>View LinkedIn ↗</a>
      </div>
    </section>
  );
}

export default function MagazinePage() {
  if (!isMallEnabled()) notFound();

  return (
    <div id="top" className={mall.page}>
      <div className={styles.magazine}>
        <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
          <defs>
            <filter id="cut" x="-25%" y="-25%" width="170%" height="180%" colorInterpolationFilters="sRGB">
              <feMorphology in="SourceAlpha" operator="dilate" radius="2.5" result="mask" />
              <feFlood floodColor="#f4e1ca" />
              <feComposite in2="mask" operator="in" result="paper" />
              <feOffset in="mask" dx="6" dy="7" result="offset" />
              <feFlood floodColor="#2c1b30" />
              <feComposite in2="offset" operator="in" result="ink" />
              <feMerge><feMergeNode in="ink" /><feMergeNode in="paper" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>
        </svg>
        <header className={styles.wrap}>
          <h1 className={styles.imprint}>It’s Meio.(The)Dev <small className={styles.plate}>Magazine</small></h1>
          <nav className={styles.plate} aria-label="Magazine">
            <a href="#devlog">Devlog</a>
            <a href="#work">Work</a>
            <a href="#games">Games</a>
            <Link className={styles.back} href="/mall">← Arcade</Link>
          </nav>
        </header>
        <main>
          <Devlog />
          <Work />
          <Games content={currentlyPlayingContent} />
        </main>
        <footer>
          <div className={styles.wrap}>
            <span className={styles.imprint}>It’s Meio.(The)Dev</span>
            <a href="#top">Back to top ↑</a>
          </div>
        </footer>
      </div>
    </div>
  );
}
