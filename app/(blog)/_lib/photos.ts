// Known post photos, keyed by the src their MDX uses. Each gives its true size, so the layout
// reserves the box before the picture decodes, and optionally a fast local copy for journal
// previews. The post reader keeps the MDX original.
type Photo = { width: number; height: number; preview?: { src: string; srcSet: string } };

const photos: Record<string, Photo> = {
  // "My desk setup", creating-in-the-age-of-ai.mdx (2048 × 1151 original).
  "https://lh3.googleusercontent.com/pw/AP1GczMP-X4EJMsG81tH1nUssABeJYmhhMsgqUT1bzNvQ0lE7JWhTsh2BfVmmHcMMGx9mibkHm1dQCyVDxMXcV_25FLml_-WVwJiLAplDnVdnsPWF5EHmuyC=w2400": {
    width: 2048,
    height: 1151,
    preview: { src: "/blog/desk-640.webp", srcSet: "/blog/desk-640.webp 640w, /blog/desk-1024.webp 1024w" },
  },
};

export function photoFor(src: string | undefined): Photo | undefined {
  return src ? photos[src] : undefined;
}
