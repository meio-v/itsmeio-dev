const PREVIEW_WORDS = 90;
const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

/**
 * The opening copy a journal entry shows: up to two leading paragraphs, cut at a sentence
 * end near 90 words, upright (a paragraph wrapped in *…* loses the emphasis). Stops at the
 * first heading, list, quote or code block. Pictures are skipped here and shown on their own.
 */
export function leadOf(content: string, fallback: string) {
  const paragraphs: string[] = [];
  let count = 0;
  for (const block of content.split(/\n\s*\n/).map((b) => b.trim())) {
    if (!block || /^!\[[^\]]*\]\([^)]*\)$/.test(block)) continue;
    if (/^(#|<|```|>|-\s|\*\s|\d+\.\s|\|)/.test(block) || paragraphs.length === 2) break;
    const text = block.replace(/^\*(?!\*)([\s\S]*)\*$/, "$1");
    const kept: string[] = [];
    for (const sentence of text.split(/(?<=[.!?…])\s+/)) {
      if (count > 0 && count + words(sentence) > PREVIEW_WORDS) break;
      kept.push(sentence);
      count += words(sentence);
    }
    if (kept.length) paragraphs.push(kept.join(" "));
    if (kept.length < text.split(/(?<=[.!?…])\s+/).length) break;
  }
  return paragraphs.length ? paragraphs.join("\n\n") : fallback;
}
