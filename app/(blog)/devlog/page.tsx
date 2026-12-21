import type { Metadata } from "next";
import Link from "next/link";
import { Bar, PostCard } from "../_components/PostCard";
import { previews } from "../_lib/posts";

export const metadata: Metadata = { title: "Devlog — itsmeio.dev" };

export default function Devlog() {
  return (
    <>
      <Bar ja="開発日誌" action={<Link href="/archive">View archive »</Link>}>Devlog</Bar>
      {previews().map((post) => (
        <PostCard key={post.slug} post={post} />
      ))}
    </>
  );
}
