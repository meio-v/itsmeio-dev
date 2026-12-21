import Link from "next/link";
import { MDXRemote } from "next-mdx-remote/rsc";
import { photoFor } from "../_lib/photos";
import { isoDate, shortDate, type PostPreview } from "../_lib/posts";
import { Sprite } from "./icons";
import styles from "../blog.module.css";

export const linkOut = {
  a: (props: React.ComponentProps<"a">) => <a {...props} target="_blank" rel="noopener noreferrer" />,
};

/** A slim cobalt section bar: English title, Japanese sublabel, optional link on the right. */
export function Bar({ children, ja, action, as: Tag = "h1" }: { children: React.ReactNode; ja?: string; action?: React.ReactNode; as?: "h1" | "h2" }) {
  return (
    <Tag className={`${styles.bar} ${styles.journalBar}`}>
      {children}
      {ja && <span lang="ja">{ja}</span>}
      {action}
    </Tag>
  );
}

export function Byline({ date }: { date: string }) {
  return (
    <p className={styles.byline}>
      <time dateTime={isoDate(date)}>{shortDate(date)}</time>
      <span>for everyone</span>
    </p>
  );
}

export function tagList(tags: string[]) {
  return tags.map((tag) => tag.toLowerCase()).join(", ");
}

/** One journal entry as the profile page lists it: icon, title, date, opening copy, photo and tags. */
export function PostCard({ post }: { post: PostPreview }) {
  const href = `/posts/${post.slug}`;
  const photo = photoFor(post.image?.src);
  return (
    <article className={styles.entry} data-reveal-item>
      <header className={styles.entryHead}>
        <Sprite name="entry" className={styles.entryIcon} />
        <h2 className={styles.entryTitle}>
          <Link href={href}>{post.title}</Link>
        </h2>
        <Byline date={post.date} />
      </header>
      <div className={styles.entryBody}>
        {post.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photo?.preview?.src ?? post.image.src}
            srcSet={photo?.preview?.srcSet}
            sizes={photo?.preview ? "(max-width: 670px) 100vw, 290px" : undefined}
            width={photo?.width}
            height={photo?.height}
            alt={post.image.alt}
          />
        )}
        <MDXRemote source={post.lead} components={linkOut} />
      </div>
      <div className={styles.actions}>
        <span className={styles.tags}>Tags: {tagList(post.tags.slice(0, 4))}</span>
        <Link href={href}>Read the rest »</Link>
      </div>
    </article>
  );
}
