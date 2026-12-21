import type { Metadata } from "next";
import Link from "next/link";
import { Bar, PostCard } from "../_components/PostCard";
import { previews } from "../_lib/posts";

export const metadata: Metadata = { title: "it's meio the dev — blog" };

export default function BlogHome() {
  return (
    <>
      <Bar ja="日記" action={<Link href="/archive">View archive »</Link>}>Latest posts</Bar>
      {previews().map((post) => (
        <PostCard key={post.slug} post={post} />
      ))}
    </>
  );
}
