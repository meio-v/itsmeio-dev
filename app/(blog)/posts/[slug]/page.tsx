import Link from "next/link";
import { notFound } from "next/navigation";
import { MDXRemote } from "next-mdx-remote/rsc";
import rehypePrettyCode from "rehype-pretty-code";
import { Tag } from "@/app/_components/Tag";
import { getAllPosts, getPostBySlug } from "@/lib/posts";
import { CardHeader, linkOut } from "../../_components/PostCard";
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
  img: ({ src, alt }: React.ComponentProps<"img">) => (
    <span className={styles.figure}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={typeof src === "string" ? src : undefined} alt={alt ?? ""} />
      {alt && <span className={styles.caption}>{alt}</span>}
    </span>
  ),
};

export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) notFound();

  return (
    <>
      <div className={styles.sectionTitle}>
        <Link href="/devlog" className={styles.backLink}>&lt; All posts</Link>
      </div>
      <article className={styles.card}>
        <CardHeader title={post.meta.title} date={post.meta.date} readingTime={post.meta.readingTime} />
        <div className={`${styles.cardBody} ${styles.prose}`} data-reveal>
          <MDXRemote
            source={post.content}
            components={components}
            options={{ mdxOptions: { rehypePlugins: [[rehypePrettyCode, { theme: "github-dark", keepBackground: false }]] } }}
          />
        </div>
        <div className={`${styles.cardBody} ${styles.cardFoot}`}>
          <div className={styles.tags}>
            {post.meta.tags.map((tag: string) => <Tag key={tag}>{tag}</Tag>)}
          </div>
        </div>
      </article>
    </>
  );
}
