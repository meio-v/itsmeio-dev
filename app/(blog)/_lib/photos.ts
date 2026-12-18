// Post photos, keyed by the src their MDX uses. Each gives its true size, so the layout reserves
// the box before the picture decodes, and local copies made from the original: `reader` for the
// post, `preview` for journal cards. The MDX keeps its original src; the site serves the local copy.
type Copy = { src: string; srcSet: string };
type Photo = { width: number; height: number; reader: Copy; preview?: Copy };

const photos: Record<string, Photo> = {
  // "My desk setup", creating-in-the-age-of-ai.mdx (2048 × 1151 original).
  "https://lh3.googleusercontent.com/pw/AP1GczMP-X4EJMsG81tH1nUssABeJYmhhMsgqUT1bzNvQ0lE7JWhTsh2BfVmmHcMMGx9mibkHm1dQCyVDxMXcV_25FLml_-WVwJiLAplDnVdnsPWF5EHmuyC=w2400": {
    width: 2048,
    height: 1151,
    reader: { src: "/blog/desk-1280.webp", srcSet: "/blog/desk-640.webp 640w, /blog/desk-1024.webp 1024w, /blog/desk-1280.webp 1280w" },
    preview: { src: "/blog/desk-640.webp", srcSet: "/blog/desk-640.webp 640w, /blog/desk-1024.webp 1024w" },
  },
  // "blender work", creating-in-the-age-of-ai.mdx (2048 × 1544 original).
  "https://lh3.googleusercontent.com/pw/AP1GczPALAaObB4zbK68oBXwXsAFR1XEn1W0zhRe-eF3kAx728cgtu02xFGvlN-QDK_1WxYm79YXZ4zYt9dWINgpFQH8YemDaN2jMv6es-rjFT6mvlmFQIq3=w2400": {
    width: 2048,
    height: 1544,
    reader: { src: "/blog/blender-1280.webp", srcSet: "/blog/blender-640.webp 640w, /blog/blender-1280.webp 1280w" },
  },
  // "The hackerman setup", creating-in-the-age-of-ai.mdx (1536 × 1024 original).
  "https://lh3.googleusercontent.com/pw/AP1GczMmmDmRxq2XCwoO-MIhJwVcvzlakKSvjuM-39l8Rc4pEY2L5bigPauTa8LvTHu70A_1Ilz1u4XpmlKSFdcR3I_m9vy2bYCDD3c42LKFraBtsy7IqPvH=w2400": {
    width: 1536,
    height: 1024,
    reader: { src: "/blog/hackerman-1280.webp", srcSet: "/blog/hackerman-640.webp 640w, /blog/hackerman-1280.webp 1280w" },
  },
};

export function photoFor(src: string | undefined): Photo | undefined {
  return src ? photos[src] : undefined;
}
