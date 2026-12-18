import { menuItems, type MenuItem } from "./heroShots";

// Port of the R2 menu layer (hero-51/in-engine/r2): Bricolage Grotesque on a
// 2 px grid for the words, 1 px for the parenthesis, stepped plum shadow.
export const MENU_WIDTH = 1600;
export const MENU_HEIGHT = 900;
export const ink = "#351633";
const dark = "#2a112e";
export const cream = "#fff4d7";
const mint = "#6dffba";
const lilac = "#d4bbe7";

export const labelLayout = {
  x: 208,
  widths: [272, 352, 316, 204],
  ys: [204, 336, 468, 600],
  height: 72,
  coin: { x: 90, size: 88 },
  soon: { x: 454, y: 621, width: 324, height: 38 },
} as const;

type Painter = (ctx: CanvasRenderingContext2D, x: number, y: number, color: string) => void;

function tile(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext("2d", { willReadFrequently: true })!;
}

function mask(word: string, width: number, height: number, step: number, slant: number, spacing: number): Painter {
  const small = step === 1;
  const gx = tile(300, 256);
  gx.font = `${small ? 700 : 800} 192px "Bricolage Grotesque"`;
  gx.textBaseline = "alphabetic";
  gx.fillStyle = "white";
  const glyphs = [...word].map((s) => {
    const m = gx.measureText(s);
    return {
      s,
      m,
      width: m.actualBoundingBoxLeft + m.actualBoundingBoxRight,
      height: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent,
    };
  });
  const w = Math.round(width / step);
  const h = Math.round(height / step);
  const grid = tile(w, h);
  grid.imageSmoothingQuality = "high";
  const gap = spacing / step;
  const space = small ? 6 : 0;
  const scale =
    (w - gap * (glyphs.length - 1) - space * glyphs.filter((g) => g.s === " ").length) /
    glyphs.reduce((n, g) => n + g.width, 0);
  let cursor = 0;
  for (const g of glyphs) {
    if (g.s === " ") {
      cursor += gap + space;
      continue;
    }
    const x = Math.round(cursor);
    const end = Math.round(cursor + scale * g.width);
    const inset = small && g.s !== "(" && g.s !== ")" ? 2 : 0;
    gx.clearRect(0, 0, 300, 256);
    gx.fillText(g.s, 4 + g.m.actualBoundingBoxLeft, 4 + g.m.actualBoundingBoxAscent);
    grid.drawImage(gx.canvas, 4, 4, g.width, g.height, x, inset, end - x, h - inset * 2);
    cursor += scale * g.width + gap;
  }
  const alpha = grid.getImageData(0, 0, w, h).data;
  const blocks: [number, number][] = [];
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++)
      if (alpha[(j * w + i) * 4 + 3] >= 126) blocks.push([i * step + Math.round((h - 1 - j) * slant) * step, j * step]);
  return (ctx, x, y, color) => {
    const cast = (dx: number, dy: number, outline: number, fill: string) => {
      ctx.fillStyle = fill;
      for (const [u, v] of blocks) ctx.fillRect(x + u + dx - outline, y + v + dy - outline, step + outline * 2, step + outline * 2);
    };
    const r = small ? 4 : 6;
    const depth = small ? 7 : 12;
    for (let k = depth; k > 0; k -= 2) cast(Math.round(k * 0.55), k, r, dark);
    cast(0, 0, r, ink);
    cast(0, 0, 0, color);
  };
}

/** Bakes every label state once, then repaints the layer with a few drawImage calls. */
export async function prepareMenu(coin: HTMLImageElement) {
  await Promise.all([
    document.fonts.load('800 192px "Bricolage Grotesque"'),
    document.fonts.load('700 192px "Bricolage Grotesque"'),
    coin.decode().catch(() => undefined),
  ]);
  const pad = 40;
  const bake = (paint: Painter, width: number, height: number, color: string) => {
    const layer = tile(width + pad * 2, height + pad * 2);
    layer.imageSmoothingEnabled = false;
    paint(layer, pad, pad, color);
    return layer.canvas;
  };
  const labels = menuItems.map((item, i) => {
    const paint = mask(item.toUpperCase(), labelLayout.widths[i], labelLayout.height, 2, 0.35, 8);
    const width = labelLayout.widths[i] + 60;
    return {
      idle: bake(paint, width, labelLayout.height, i === 3 ? lilac : cream),
      focus: bake(paint, width, labelLayout.height, mint),
    };
  });
  const { soon } = labelLayout;
  const soonLayer = bake(mask("(COMING SOON)", soon.width, soon.height, 1, 0.32, 4), soon.width + 30, soon.height, cream);

  return (ctx: CanvasRenderingContext2D, focused: MenuItem | null, withCoin = true) => {
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, MENU_WIDTH, MENU_HEIGHT);
    labels.forEach((label, i) => {
      ctx.drawImage(menuItems[i] === focused ? label.focus : label.idle, labelLayout.x - pad, labelLayout.ys[i] - pad);
    });
    ctx.drawImage(soonLayer, soon.x - pad, soon.y - pad);
    if (focused && withCoin) {
      const y = labelLayout.ys[menuItems.indexOf(focused)] - 4;
      ctx.drawImage(coin, 0, 492, 22, 22, labelLayout.coin.x, y, labelLayout.coin.size, labelLayout.coin.size);
    }
  };
}
