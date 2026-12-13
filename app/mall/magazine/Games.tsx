"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { formatCurrentStatus, type CurrentlyPlayingContent } from "@/lib/currently-playing";
import { CurrentlyPlayingDialog } from "../_components/CurrentlyPlayingDialog";
import { LocalCat } from "./LocalCat";
import styles from "./magazine.module.css";

const historyHash = "#currently-playing";

export function Games({ content }: { content: CurrentlyPlayingContent }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLAnchorElement>(null);
  const { current, emptyMessage } = content;

  useEffect(() => {
    function syncHistory() {
      setOpen(location.hash === historyHash);
    }
    syncHistory();
    window.addEventListener("hashchange", syncHistory);
    return () => window.removeEventListener("hashchange", syncHistory);
  }, []);

  function closeHistory() {
    if (history.state?.magazineHistory) {
      history.back();
    } else {
      history.replaceState(null, "", "#games");
      setOpen(false);
      requestAnimationFrame(() => trigger.current?.focus());
    }
  }

  return (
    <>
      <section className={styles.games} id="games">
        <div className={`${styles.wrap} ${styles.play}`}>
          <h2>Games<Image unoptimized className={styles.disc} alt="" src="/mall/stickers/doodles/music-minidisc.png" width={423} height={418} /></h2>
          <aside className={styles.ticket}>
            <h3 className={styles.plate}>Now Playing</h3>
            {current ? (
              <p>
                <strong>{current.title}</strong><br />
                {current.platform} · {formatCurrentStatus(current.status)}
                {current.note && <><br />{current.note}</>}
              </p>
            ) : <p>{emptyMessage}</p>}
            <div className={styles.stub}>
              <a ref={trigger} className={styles.history} href={historyHash} aria-haspopup="dialog"
                onClick={event => {
                  if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                  event.preventDefault();
                  event.currentTarget.focus({ preventScroll: true });
                  history.pushState({ magazineHistory: true }, "", historyHash);
                  setOpen(true);
                }}>
                Play history →
              </a>
            </div>
          </aside>
          <LocalCat />
        </div>
      </section>
      <CurrentlyPlayingDialog content={content} open={open} onRequestClose={closeHistory} />
    </>
  );
}
