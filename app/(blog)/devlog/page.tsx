import type { Metadata } from "next";
import { PostCard, SectionTitle } from "../_components/PostCard";
import { previews } from "../_lib/posts";

export const metadata: Metadata = { title: "Devlog — itsmeio.dev" };

export default function Devlog() {
  return (
    <>
      <SectionTitle>Devlog</SectionTitle>
      {previews().map((post) => (
        <PostCard key={post.slug} post={post} />
      ))}
    </>
  );
}
