import type { Metadata } from "next";
import { PostCard, SectionTitle } from "../_components/PostCard";
import { previews } from "../_lib/posts";
import styles from "../blog.module.css";

export const metadata: Metadata = { title: "it's meio the dev — blog" };

export default function BlogHome() {
  const posts = previews();
  return (
    <>
      <SectionTitle>Home</SectionTitle>
      <section className={styles.note} data-reveal-item>
        <p>
          Hey! How are you? I hope you&apos;re having a great day. Welcome to my website. It has things I
          like—mostly games, tech, passing hobbies, and personal stuff. If you like those things, I recommend
          looking around.
        </p>
      </section>
      <h2 className={styles.subTitle}>Latest posts</h2>
      {posts.map((post) => (
        <PostCard key={post.slug} post={post} />
      ))}
    </>
  );
}
