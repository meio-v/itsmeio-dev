import type { Metadata } from "next";
import { currentlyPlayingContent } from "@/content/currently-playing";
import { formatCompletionDate, formatCurrentStatus, type CurrentlyPlayingContent } from "@/lib/currently-playing";
import { Bar } from "../_components/PostCard";
import { Sprite } from "../_components/icons";
import styles from "../blog.module.css";

export const metadata: Metadata = { title: "Games — itsmeio.dev" };

const content: CurrentlyPlayingContent = currentlyPlayingContent;

export default function Games() {
  const { current } = content;
  return (
    <>
      <Bar ja="ゲーム">Games</Bar>
      <article className={styles.entry} data-reveal-item>
        <header className={styles.entryHead}>
          <Sprite name="pad" className={styles.entryIcon} />
          <h2 className={`${styles.entryTitle} ${styles.plainTitle}`}>Now playing</h2>
        </header>
        <div className={styles.entryBody}>
          <p>
            {current ? <><strong>{current.title}</strong> · {current.platform} · {formatCurrentStatus(current.status)} {current.note}</> : content.emptyMessage}
          </p>
        </div>
      </article>
      <section className={styles.block} data-reveal-item>
        <h2 className={styles.subhead}>
          Recently completed <span>{content.recentlyCompleted.length} cleared</span>
        </h2>
        {content.recentlyCompleted.length === 0 ? (
          <p className={styles.plain}>Nothing cleared yet.</p>
        ) : (
          <ol className={styles.log} data-reveal>
            {content.recentlyCompleted.map((game) => (
              <li key={`${game.title}-${game.completed}`}>
                <span>{game.title}</span>
                <time dateTime={game.completed}>{formatCompletionDate(game.completed)}</time>
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}
