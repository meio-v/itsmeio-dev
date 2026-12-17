import { getAllPosts, getPostBySlug, type PostMeta } from "@/lib/posts";

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026.02.17" → "Feb 17, '26" */
export function shortDate(date: string) {
  const [year, month, day] = date.split(/[.-]/).map(Number);
  if (!year || !month) return date;
  return `${months[month - 1]} ${day ?? ""}, '${String(year).slice(2)}`;
}

export function isoDate(date: string) {
  return date.replaceAll(".", "-");
}

export type PostPreview = PostMeta & { lead: string; image: { src: string; alt: string } | null };

/** The opening paragraph and first picture, as the Multiply-style cards show them. */
export function previews(): PostPreview[] {
  return getAllPosts().map((meta) => {
    const content = getPostBySlug(meta.slug)?.content ?? "";
    const blocks = content.split(/\n\s*\n/).map((block) => block.trim());
    const lead = blocks.find((block) => block && !/^(!\[|#|<|```|>|-|\*\s)/.test(block)) ?? meta.excerpt;
    const picture = /!\[([^\]]*)\]\(([^)\s]+)\)/.exec(content);
    return {
      ...meta,
      lead: lead.replace(/^\*(?!\*)([\s\S]*)\*$/, "$1"),
      image: picture ? { alt: picture[1], src: picture[2] } : null,
    };
  });
}
