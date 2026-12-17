import type { Metadata } from "next";
import { currentlyPlayingContent } from "@/content/currently-playing";
import { formatCompletionDate, formatCurrentStatus, type CurrentlyPlayingContent } from "@/lib/currently-playing";
import { SectionTitle } from "../_components/PostCard";
import { GamesIcon } from "../_components/icons";
import styles from "../blog.module.css";

export const metadata: Metadata = { title: "Games — itsmeio.dev" };

const content: CurrentlyPlayingContent = currentlyPlayingContent;

export default function Games() {
  const { current } = content;
  return (
    <>
      <SectionTitle>Games</SectionTitle>
      <article className={styles.card} data-reveal-item>
        <header className={styles.cardHeader}>
          <GamesIcon className={styles.postIcon} />
          <h2 className={styles.cardTitle}>Now playing</h2>
        </header>
        <div className={styles.cardBody}>
          <p className={styles.lead}>
            {current ? <><strong>{current.title}</strong> · {current.platform} · {formatCurrentStatus(current.status)} {current.note}</> : content.emptyMessage}
          </p>
        </div>
      </article>
      <article className={styles.card} data-reveal-item>
        <header className={styles.cardHeader}>
          <GamesIcon className={styles.postIcon} />
          <h2 className={styles.cardTitle}>Recently completed</h2>
          <p className={styles.cardMeta}><span>{content.recentlyCompleted.length} cleared</span></p>
        </header>
        <div className={styles.cardBody}>
          <ol className={styles.list} data-reveal>
            {content.recentlyCompleted.map((game) => (
              <li key={`${game.title}-${game.completed}`}>
                <span>{game.title}</span>
                <time dateTime={game.completed}>{formatCompletionDate(game.completed)}</time>
              </li>
            ))}
          </ol>
        </div>
      </article>
    </>
  );
}
