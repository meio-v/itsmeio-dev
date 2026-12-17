import Link from "next/link";
import { MDXRemote } from "next-mdx-remote/rsc";
import { Tag } from "@/app/_components/Tag";
import { isoDate, shortDate, type PostPreview } from "../_lib/posts";
import { PostIcon } from "./icons";
import styles from "../blog.module.css";

export const linkOut = {
  a: (props: React.ComponentProps<"a">) => <a {...props} target="_blank" rel="noopener noreferrer" />,
};

export function CardHeader({ title, date, readingTime, href }: { title: string; date: string; readingTime: string; href?: string }) {
  return (
    <header className={styles.cardHeader}>
      <PostIcon className={styles.postIcon} />
      <h2 className={styles.cardTitle}>{href ? <Link href={href}>{title}</Link> : title}</h2>
      <p className={styles.cardMeta}>
        <time dateTime={isoDate(date)}>{shortDate(date)}</time>
        <span>{readingTime}</span>
      </p>
    </header>
  );
}

export function PostCard({ post }: { post: PostPreview }) {
  const href = `/posts/${post.slug}`;
  return (
    <article className={styles.card} data-reveal-item>
      <CardHeader title={post.title} date={post.date} readingTime={post.readingTime} href={href} />
      <div className={styles.cardBody}>
        <div className={post.image ? styles.leadWithImage : undefined}>
          <div className={styles.lead}>
            <MDXRemote source={post.lead} components={linkOut} />
          </div>
          {post.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className={styles.leadImage} src={post.image.src} alt={post.image.alt} />
          )}
        </div>
        <div className={styles.cardFoot}>
          <div className={styles.tags}>
            {post.tags.slice(0, 4).map((tag) => (
              <Tag key={tag}>{tag}</Tag>
            ))}
          </div>
          <Link href={href} className={styles.readMore}>
            Read post <span aria-hidden="true">▶</span>
          </Link>
        </div>
      </div>
    </article>
  );
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h1 className={styles.sectionTitle}>{children}</h1>;
}
