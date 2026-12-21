// The blog's drawn art, adapted from the round-three study (decision 59):
// the tiled wallpaper, the small stationery sprites and the Tomato & Cobalt cover.
import Link from "next/link";
import styles from "../blog.module.css";

/** The repeating GIF-style tile behind the sheet: dots, goggled cats and sparks. */
export function Wallpaper() {
  return (
    <svg className={styles.wallpaper} aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <pattern id="bw-dots" width="6" height="6" patternUnits="userSpaceOnUse">
          <path fill="var(--tile)" d="M0 0h2v2H0zM3 3h2v2H3z" />
        </pattern>
        <g id="bw-cat" fill="var(--tile)" shapeRendering="crispEdges">
          <path fillRule="evenodd" d="M0 4h2V0h3v2h3v2h8V2h3V0h3v4h2v11h-3v2h-4v2H7v-2H3v-2H0z M3 7h6v6H3z M15 7h6v6h-6z M10 8h4v2h-4z" />
          <path fill="var(--spark)" d="M4 8h2v2H4zM16 8h2v2h-2z" />
        </g>
        <path id="bw-spark" fill="var(--spark)" d="M6 0h2v4h2v2h4v2h-4v2H8v4H6v-4H4V8H0V6h4V4h2z" />
        <pattern id="bw-repeat" width="144" height="120" patternUnits="userSpaceOnUse">
          <rect width="144" height="120" fill="url(#bw-dots)" opacity=".68" />
          <use href="#bw-cat" x="8" y="15" />
          <use href="#bw-cat" x="80" y="75" />
          <use href="#bw-spark" x="84" y="14" />
          <use href="#bw-spark" x="12" y="74" />
          <path fill="var(--spark)" d="M53 48h4v4h-4zM125 108h4v4h-4z" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#bw-repeat)" />
    </svg>
  );
}

/** 16 and 24 px spot drawings for the journal, side links and arcade button. */
export function Sprites() {
  return (
    <svg aria-hidden="true" style={{ position: "absolute", width: 0, height: 0 }} xmlns="http://www.w3.org/2000/svg">
      <defs>
        <symbol id="bi-case" viewBox="0 0 16 16">
          <path fill="#17111c" fillRule="evenodd" d="M5 1h6v3h4v1h1v9H0V5h1V4h4zm1 1v2h4V2z" />
          <path fill="#f44a1b" d="M1 5h14v4H1zM1 10h14v3H1z" />
          <path fill="#ffe023" d="M7 8h2v3H7zM1 5h13v1H1z" />
        </symbol>
        <symbol id="bi-book" viewBox="0 0 16 16">
          <path fill="#17111c" d="M2 1h11v1h1v13H2v-2H1v-1h1V9H1V8h1V5H1V4h1z" />
          <path fill="#2461ef" d="M3 2h10v10H3z" />
          <path fill="#fff" d="M3 13h10v1H3zM6 4h5v3H6z" />
          <path fill="#56eaff" d="M4 2h1v10H4zM2 4h2v1H2zM2 8h2v1H2zM2 12h2v1H2z" />
        </symbol>
        <symbol id="bi-pad" viewBox="0 0 16 16">
          <path fill="#14110f" d="M6 1h3v3h5v1h1v2h1v6h-1v1h-3v-1h-1v-2H5v2H4v1H1v-1H0V7h1V5h1V4h6V2H6z" />
          <path fill="#b8c5de" d="M2 5h12v2h1v6h-3v-3H4v3H1V7h1z" />
          <path fill="white" d="M2 5h12v1H2z" />
          <path fill="#11152f" d="M2 8h5v1H2zM4 6h1v5H4z" />
          <path fill="#e60018" d="M12 6h2v2h-2z" />
          <path fill="#1835e0" d="M10 8h2v2h-2z" />
        </symbol>
        <symbol id="bi-folder" viewBox="0 0 16 16">
          <path fill="#14110f" d="M0 2h6v1h1v1h8v3h1v3h-1v4H0z" />
          <path fill="#f29417" d="M1 3h5v2h8v1H3v2H1z" />
          <path fill="#ffdc26" d="M3 7h12v2h-1v4H1v-2h1V9h1z" />
          <path fill="#fff" d="M3 7h11v1H3z" />
        </symbol>
        <symbol id="bi-note" viewBox="0 0 16 16">
          <path fill="#15173b" d="M5 3h4V2h4V1h2v11h-1v1h-4v-1H9V9h1V8h3V5h-3v1H7v8H6v1H2v-1H1v-3h1v-1h3z" />
          <path fill="#ff3285" d="M6 4h4V3h4v1h-4v1H6zM2 11h4v2H2zm8-2h4v2h-4z" />
        </symbol>
        <symbol id="bi-entry" viewBox="0 0 24 24">
          <path fill="#131333" d="M2 1h13v1h1v1h1v1h1v1h1v18H2z" />
          <path fill="#fcf9e6" d="M3 2h11v5h4v15H3z" />
          <path fill="#4271d9" d="M5 6h6v1H5zM5 9h10v1H5zM5 12h7v1H5zM5 15h5v1H5z" />
          <g transform="translate(20 3) rotate(42)">
            <path fill="#151524" d="M0 0h6v17H5v2H4v2H2v-2H1v-2H0z" />
            <path fill="#ffca00" d="M1 5h4v11H1z" />
            <path fill="#ff5252" d="M1 1h4v3H1z" />
            <path fill="white" d="M1 5h1v11H1zM2 16h2v2H2z" />
          </g>
        </symbol>
        <symbol id="bi-cab" viewBox="0 0 24 24">
          <path fill="white" d="M5 0h14v3h-1v9h3v3h-1v8H4v-8H3v-3h3V3H5z" />
          <path fill="#17122e" d="M6 1h12v2H6zM7 4h10v8H7zM5 14h14v1H5zM7 16h10v6H7z" />
          <path fill="#02deff" d="M8 5h8v6H8zM5 16h1v5H5zM18 16h1v5h-1z" />
          <path fill="#ff2510" d="M7 1h9v1H7zM7 12h2v2H7zM14 13h2v1h-2zM12 13h1v1h-1zM12 17h3v4h-3z" />
          <path fill="#131428" d="M11 6h2v1h1v3h-4V7h1z" />
          <path fill="#ffcf08" d="M13 18h1v2h-1zM9 10h6v1H9z" />
        </symbol>
      </defs>
    </svg>
  );
}

/** Masthead 2, Tomato & Cobalt: one shallow banner that links Home. */
export function Cover() {
  return (
    <Link href="/blog" className={styles.cover} aria-label="It’s Meio.(The)Dev — Home">
      <svg className={styles.sky} viewBox="0 0 864 164" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <pattern id="bc-tone" width="6" height="6" patternUnits="userSpaceOnUse">
            <circle cx="1.6" cy="1.6" r="1.28" fill="var(--type-edge)" />
            <circle cx="4.6" cy="4.6" r="1.28" fill="var(--type-edge)" />
          </pattern>
          <pattern id="bc-cloud" width="6" height="6" patternUnits="userSpaceOnUse">
            <circle cx="1.5" cy="1.5" r="1.2" fill="white" />
          </pattern>
          <path id="bc-star" d="M0 -13L2 -3 12 0 2 2 0 13 -2 2 -12 0 -2 -3Z" />
          <g id="bc-city" fill="var(--shore)">
            <path d="M0 0v-5h6v-3h4v-14h3v-3h1v3h4v8h3v-5h6v-6h2v-5h1v5h2v6h1v11h4v-2h5v-5h5v5h2v-2h5v8h5v-3h4v-9h4v6h3v-16h1v-6h1v6h3v10h3v-5h4v15h5v2h4v-7h6v-7h3v-2h3v2h3v10h6v-4h4v5h6v-7h5v4h9v-2h3v7h8v-4h8v-8h4v2h2V0Z" />
            <path fill="var(--lemon)" d="M13 -18h2v1h-2zM24 -16h2v1h-2zM31 -11h1v2h-1zM44 -10h1v1h-1zM72 -21h2v1h-2zM72 -17h2v1h-2zM79 -12h2v2h-2zM101 -15h3v1h-3zM103 -11h1v1h-1zM56 -4h2v1h-2zM8 -6h1v1H8z" />
          </g>
        </defs>
        <rect width="864" height="164" fill="var(--sky)" />
        <path fill="var(--flare)" opacity=".58" d="M620 96L40 0H182ZM620 96L302 0H456ZM620 96L520 0H586ZM620 96L643 0H689ZM620 96L745 0H839ZM620 96L864 24V78ZM620 96L0 80V48ZM620 96L0 108V136ZM620 96L267 164H0Z" />
        <path fill="url(#bc-tone)" opacity=".58" d="M0 0h380L97 164H0zM493 164L702 0h162v164z" />
        <circle cx="669" cy="82" r="114" fill="var(--sun)" />
        <path fill="url(#bc-cloud)" d="M537 145L744 -36 820 82 711 164Z" />
        <path fill="var(--haze)" d="M34 149L150 141 342 139 210 137 444 129 590 131 492 126 668 123 746 116 864 120V164H34Z" />
        <path fill="var(--foam)" d="M403 120l138 -4 -27 5 -44 1zM248 131l108 -5 44 2zM460 113l125 -5 -79 6zM41 134l174 -4 -39 4z" />
        <path fill="var(--shore)" d="M0 160L594 153 864 133V164H0Z" />
        <use href="#bc-city" transform="translate(26 164) scale(.88 .96)" />
        <use href="#bc-city" transform="translate(316 159) scale(.75 .62)" />
        <use href="#bc-city" transform="translate(424 157) scale(1.08 1.25)" />
        <use href="#bc-city" transform="translate(590 156) scale(.9 .8)" />
        <g fill="var(--lemon)">
          <use href="#bc-star" transform="translate(88 32) rotate(12) scale(1.1)" />
          <use href="#bc-star" transform="translate(121 19) scale(.5)" />
          <use href="#bc-star" transform="translate(283 18) scale(.6)" />
          <use href="#bc-star" transform="translate(513 120) scale(.84)" />
          <use href="#bc-star" transform="translate(598 25) rotate(-18) scale(1.45)" />
        </g>
        <g fill="white">
          <use href="#bc-star" transform="translate(63 51) scale(.45)" />
          <use href="#bc-star" transform="translate(200 28) scale(.59)" />
          <use href="#bc-star" transform="translate(408 13) scale(.4)" />
          <use href="#bc-star" transform="translate(539 106) scale(.48)" />
          <use href="#bc-star" transform="translate(621 14) scale(.4)" />
        </g>
      </svg>
      <span className={styles.spine} lang="ja">めいおのブログ</span>
      <span className={styles.strip}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/mall/stickers/doodles/moped-photo-strip.png" alt="" />
      </span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className={styles.bike} src="/mall/stickers/moped.png" alt="" />
      <span className={styles.word} aria-hidden="true">
        It’s Meio.(The)<span>Dev</span>
      </span>
      <span className={styles.url} aria-hidden="true">itsmeio.dev</span>
    </Link>
  );
}
