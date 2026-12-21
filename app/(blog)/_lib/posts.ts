import { getAllPosts, getPostBySlug, type PostMeta } from "@/lib/posts";
import { leadOf } from "./lead";

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026.02.17" → "Feb 17, ’26" */
export function shortDate(date: string) {
  const [year, month, day] = date.split(/[.-]/).map(Number);
  if (!year || !month) return date;
  return `${months[month - 1]} ${day ?? ""}, ’${String(year).slice(2)}`;
}

export function isoDate(date: string) {
  return date.replaceAll(".", "-");
}

export type PostPreview = PostMeta & { lead: string; image: { src: string; alt: string } | null };

export function previews(): PostPreview[] {
  return getAllPosts().map((meta) => {
    const content = getPostBySlug(meta.slug)?.content ?? "";
    const picture = /!\[([^\]]*)\]\(([^)\s]+)\)/.exec(content);
    return {
      ...meta,
      lead: leadOf(content, meta.excerpt),
      image: picture ? { alt: picture[1], src: picture[2] } : null,
    };
  });
}
