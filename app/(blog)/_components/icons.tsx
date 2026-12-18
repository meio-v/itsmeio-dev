// Spot drawings from the sprite sheet in BlogArt's <Sprites />.
import styles from "../blog.module.css";

export type SpriteName = "case" | "book" | "pad" | "folder" | "note" | "entry" | "cab";

export function Sprite({ name, className }: { name: SpriteName; className?: string }) {
  return (
    <svg aria-hidden="true" className={className ?? styles.pixel}>
      <use href={`#bi-${name}`} />
    </svg>
  );
}
