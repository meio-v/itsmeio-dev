import type { Metadata } from "next";
import Link from "next/link";
import { getAllPosts } from "@/lib/posts";
import { Bar } from "../_components/PostCard";
import { isoDate, shortDate } from "../_lib/posts";
import styles from "../blog.module.css";

export const metadata: Metadata = { title: "Archive — itsmeio.dev" };

export default function Archive() {
  const posts = getAllPosts();
  const years = new Map<string, typeof posts>();
  for (const post of posts) years.set(post.date.slice(0, 4), [...(years.get(post.date.slice(0, 4)) ?? []), post]);
  return (
    <>
      <Bar ja="過去ログ">Archive</Bar>
      {posts.length === 0 && <p className={styles.plain}>Nothing posted yet.</p>}
      {[...years].map(([year, entries]) => (
        <section key={year} className={styles.block} data-reveal-item>
          <h2 className={styles.subhead}>
            {year} <span>{entries.length === 1 ? "1 post" : `${entries.length} posts`}</span>
          </h2>
          <ol className={styles.log}>
            {entries.map((post) => (
              <li key={post.slug}>
                <Link href={`/posts/${post.slug}`}>{post.title}</Link>
                <time dateTime={isoDate(post.date)}>{shortDate(post.date)}</time>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </>
  );
}
