"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { formatCompletionDate, formatCurrentStatus, getRecentPreview, type CurrentlyPlayingContent } from "@/lib/currently-playing";
import type { MagazineSection } from "../_lib/scene-contract";
import styles from "./reader.module.css";

export type StopPost = { slug: string; title: string; date: string; body: ReactNode };

type ReaderProps = {
  section: MagazineSection;
  label: string;
  content: CurrentlyPlayingContent;
  posts: StopPost[];
  riding: boolean;
  detail: string | null;
  readDetail(slug: string): void;
  close(): void;
};

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function PostDate({ date }: { date: string }) {
  const iso = date.replaceAll(".", "-");
  return <time dateTime={iso}>{dateFormat.format(new Date(iso))}</time>;
}

function Games({ content, history }: { content: CurrentlyPlayingContent; history: boolean }) {
  const { current } = content;
  const cleared = history ? content.recentlyCompleted : getRecentPreview(content);
  return <>
    {history ? <h3 data-detail="" tabIndex={-1}>Play history</h3> : <>
      <h3>Now Playing</h3>
      {current ? <p><strong>{current.title}</strong> · {current.platform} · {formatCurrentStatus(current.status)} {current.note}</p> : <p>{content.emptyMessage}</p>}
      <h3>Recently completed</h3>
    </>}
    <ol>{cleared.map(game => <li key={`${game.title}-${game.completed}`}>
      <span>{game.title}</span><time dateTime={game.completed}>{formatCompletionDate(game.completed)}</time>
    </li>)}</ol>
  </>;
}

function Work() {
  return <>
    <h3>AI Business Intelligence Platform</h3>
    <p>I led the work on AI integrations, knowledge graphs and meeting data for an executive team.</p>
    <h3>Same-Day Delivery Platform</h3>
    <p>I designed backend services for a parcel delivery platform operating in two countries.</p>
    <a href="https://www.linkedin.com/in/meio/" target="_blank" rel="noopener noreferrer">LinkedIn ↗</a>
  </>;
}

function WorkHint({ region }: { region: React.RefObject<HTMLDivElement | null> }) {
  const [more, setMore] = useState(false);
  useLayoutEffect(() => {
    const root = region.current!;
    const observer = new IntersectionObserver(([entry]) => setMore(entry.intersectionRatio < 1), { root, threshold: 1 });
    observer.observe(root.lastElementChild!);
    return () => observer.disconnect();
  }, [region]);

  return <span className={styles.workHint} aria-hidden="true">{more && "More below ↓"}</span>;
}

function fitReader(region: HTMLElement, available: number) {
  const start = region.getBoundingClientRect().top - region.scrollTop;
  let edge = start + available;
  function keepWhole(top: number, bottom: number) {
    if (top > start + 44 && top < edge && bottom > edge) edge = top;
  }

  for (const item of region.querySelectorAll(":scope > ol > li, :scope > button")) {
    const rect = item.getBoundingClientRect();
    const heading = item.matches("li:first-child") ? item.parentElement?.previousElementSibling : null;
    keepWhole(heading?.matches("h3") ? heading.getBoundingClientRect().top : rect.top, rect.bottom);
  }

  const text = document.createTreeWalker(region, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (text.nextNode()) {
    range.selectNodeContents(text.currentNode);
    for (const line of range.getClientRects()) {
      if (line.top >= edge) return edge - start;
      keepWhole(line.top, line.bottom);
    }
  }
  return edge - start;
}

export function StopReader({ section, label, posts, content, riding, detail, readDetail, close }: ReaderProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const continuation = useRef<HTMLSpanElement>(null);
  const returnButton = useRef<HTMLButtonElement>(null);
  const previous = useRef<{ slug: string; scroll: number } | null>(null);
  const post = posts.find(entry => entry.slug === detail);

  useLayoutEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    return () => panel.close();
  }, []);

  useLayoutEffect(() => {
    const hint = continuation.current;
    if (!hint) return;
    const region = body.current!;
    const viewport = region.parentElement!;
    const updateHint = () => {
      hint.hidden = region.scrollHeight - region.clientHeight - region.scrollTop <= 1;
    };
    function fit() {
      region.style.maxHeight = `${fitReader(region, viewport.getBoundingClientRect().height)}px`;
      updateHint();
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(viewport);
    for (const child of region.children) observer.observe(child);
    region.addEventListener("scroll", updateHint);
    return () => {
      observer.disconnect();
      region.removeEventListener("scroll", updateHint);
    };
  }, [section, detail]);

  useLayoutEffect(() => {
    const region = body.current!;
    const restore = detail ? null : previous.current;
    const target = restore ? Array.from(region.querySelectorAll<HTMLElement>("[data-item]")).find(item => item.dataset.item === restore.slug) : null;
    region.scrollTop = restore?.scroll ?? 0;
    (target ?? region.querySelector<HTMLElement>("[data-detail]") ?? heading.current)?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [detail]);

  function select(slug: string) {
    previous.current = { slug, scroll: body.current!.scrollTop };
    readDetail(slug);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    event.stopPropagation();
    if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
    if (event.key === "Escape") {
      event.preventDefault();
      if (!event.repeat) window.history.back();
      return;
    }
    const region = body.current;
    if (region && event.target === region && !event.shiftKey && (event.key === "Home" || event.key === "End")) {
      event.preventDefault();
      region.scrollTo({ top: event.key === "Home" ? 0 : region.scrollHeight, behavior: "instant" });
      return;
    }
    if (event.key !== "Tab") return;
    if (event.shiftKey && (event.target === heading.current || event.target === body.current)) {
      event.preventDefault();
      returnButton.current?.focus();
    } else if (!event.shiftKey && event.target === returnButton.current) {
      event.preventDefault();
      body.current?.focus();
    }
  }

  return <dialog ref={dialog} className={styles.reader} data-origin={riding ? "ride" : "cabinet"}
    onKeyDown={handleKeyDown}
    aria-labelledby="stop-title" onCancel={event => { event.preventDefault(); window.history.back(); }}>
    <h2 id="stop-title" tabIndex={-1} ref={heading} data-word={section}>{label}</h2>
    <div className={styles.viewport}>
      <div className={styles.body} ref={body} tabIndex={0} role="region" aria-label={`${label} content`}>
        {section === "devlog" && (post ? <article>
          <h3 data-detail="" tabIndex={-1}>{post.title}</h3><PostDate date={post.date} />{post.body}
        </article> : posts.map(entry => <button key={entry.slug} type="button" data-item={entry.slug} onClick={() => select(entry.slug)}>
          <PostDate date={entry.date} /><strong>{entry.title}</strong>
        </button>))}
        {section === "work" && <Work />}
        {section === "games" && <>
          <Games content={content} history={!!detail} />
          {!detail && <button type="button" data-item="history" onClick={() => select("history")}>Play history</button>}
        </>}
      </div>
    </div>
    <div className={styles.actions}>
      {section === "work" ? <WorkHint region={body} /> : <span className={styles.continuation} ref={continuation} aria-hidden="true">More below ↓</span>}
      {detail && <button type="button" onClick={() => window.history.back()}>{post ? "All posts" : "Back to Games"}</button>}
      <button ref={returnButton} type="button" onClick={close}>Back to {riding ? "ride" : "cabinet"}</button>
    </div>
  </dialog>;
}
