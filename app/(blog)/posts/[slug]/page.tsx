import Link from "next/link";
import { notFound } from "next/navigation";
import { MDXRemote } from "next-mdx-remote/rsc";
import rehypePrettyCode from "rehype-pretty-code";
import { getAllPosts, getPostBySlug } from "@/lib/posts";
import { Bar, Byline, linkOut, tagList } from "../../_components/PostCard";
import { photoFor } from "../../_lib/photos";
import { Sprite } from "../../_components/icons";
import styles from "../../blog.module.css";

export function generateStaticParams() {
  return getAllPosts().map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) return { title: "Post not found" };
  return { title: `${post.meta.title} — itsmeio.dev`, description: post.meta.excerpt };
}

const components = {
  ...linkOut,
  img: ({ src, alt }: React.ComponentProps<"img">) => {
    const url = typeof src === "string" ? src : undefined;
    const photo = photoFor(url);
    return (
      <span className={styles.figure}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photo?.reader.src ?? url}
          srcSet={photo?.reader.srcSet}
          sizes={photo ? "(max-width: 670px) calc(100vw - 30px), 640px" : undefined}
          width={photo?.width}
          height={photo?.height}
          // Fixed ratio: the 640/1280 copies round their heights, so the
          // loaded image would otherwise nudge the page by a pixel.
          style={photo ? { aspectRatio: `${photo.width} / ${photo.height}` } : undefined}
          alt={alt ?? ""}
        />
        {alt && <span className={styles.caption}>{alt}</span>}
      </span>
    );
  },
};

export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) notFound();

  return (
    <>
      <Bar as="h2" ja="開発日誌" action={<Link href="/devlog">« All posts</Link>}>Devlog</Bar>
      <article className={`${styles.entry} ${styles.reader}`}>
        <header className={styles.entryHead}>
          <Sprite name="entry" className={styles.entryIcon} />
          <h1 className={`${styles.entryTitle} ${styles.plainTitle}`}>{post.meta.title}</h1>
          <Byline date={post.meta.date} />
        </header>
        <div className={styles.prose} data-reveal>
          <MDXRemote
            source={post.content}
            components={components}
            options={{ mdxOptions: { rehypePlugins: [[rehypePrettyCode, { theme: "github-dark-high-contrast", keepBackground: false }]] } }}
          />
        </div>
        <div className={styles.actions}>
          <span className={styles.tags}>Tags: {tagList(post.meta.tags)}</span>
          <Link href="/devlog">« All posts</Link>
        </div>
      </article>
    </>
  );
}
