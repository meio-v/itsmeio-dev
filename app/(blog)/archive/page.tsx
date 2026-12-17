import type { Metadata } from "next";
import Link from "next/link";
import { getAllPosts } from "@/lib/posts";
import { SectionTitle } from "../_components/PostCard";
import { isoDate, shortDate } from "../_lib/posts";
import styles from "../blog.module.css";

export const metadata: Metadata = { title: "Archive — itsmeio.dev" };

export default function Archive() {
  const posts = getAllPosts();
  const years = new Map<string, typeof posts>();
  for (const post of posts) years.set(post.date.slice(0, 4), [...(years.get(post.date.slice(0, 4)) ?? []), post]);
  return (
    <>
      <SectionTitle>Archive</SectionTitle>
      {[...years].map(([year, entries]) => (
        <section key={year} className={styles.card} data-reveal-item>
          <header className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>{year}</h2>
            <p className={styles.cardMeta}><span>{entries.length} posts</span></p>
          </header>
          <div className={styles.cardBody}>
            <ol className={styles.list}>
              {entries.map((post) => (
                <li key={post.slug}>
                  <Link href={`/posts/${post.slug}`}>{post.title}</Link>
                  <time dateTime={isoDate(post.date)}>{shortDate(post.date)}</time>
                </li>
              ))}
            </ol>
          </div>
        </section>
      ))}
    </>
  );
}
