import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MDXRemote } from "next-mdx-remote/rsc";
import "@fontsource/bricolage-grotesque/400.css";
import "@fontsource/anton/400.css";
import "@fontsource/bricolage-grotesque/700.css";
import "@fontsource/bricolage-grotesque/800.css";
import "@fontsource/dotgothic16/400.css";
import "@fontsource/goldman/700.css";
import "@fontsource/redaction-20/400-italic.css";
import "@fontsource/wdxl-lubrifont-jp-n/400.css";

import { currentlyPlayingContent } from "@/content/currently-playing";
import { isMallEnabled } from "@/lib/mall-feature";
import { getAllPosts, getPostBySlug } from "@/lib/posts";

import { MallExperience } from "./_components/MallExperience";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mall ride — itsmeio.dev",
  description:
    "Take a small after-hours ride through Meio's corner of the internet.",
};

export default function MallPage() {
  if (!isMallEnabled()) notFound();

  const posts = getAllPosts().map(({ slug, title, date }) => {
    const post = getPostBySlug(slug);
    if (!post) notFound();
    return {
      slug, title, date,
      body: <MDXRemote source={post.content} components={{
        a: props => <a {...props} target="_blank" rel="noopener noreferrer" />,
      }} />,
    };
  });
  return <MallExperience content={currentlyPlayingContent} posts={posts} />;
}
