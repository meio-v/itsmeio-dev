"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useReducer, useRef, useState, type MouseEvent } from "react";

import type { CurrentlyPlayingContent as CurrentlyPlayingContentType } from "@/lib/currently-playing";

import { initialMallExperienceState, mallExperienceReducer } from "../_lib/experience-state";
import type { MagazineSection, RoadStop, SceneCommandPort, SceneEvent } from "../_lib/scene-contract";
import type { RideAudioState } from "../_runtime/rideAudio";
import styles from "../mall.module.css";
import { CurrentlyPlayingContent } from "./CurrentlyPlayingContent";
import { CurrentlyPlayingDialog } from "./CurrentlyPlayingDialog";
import { MallSceneSlot } from "./MallSceneSlot";
import { useRideDoorway } from "./useRideDoorway";
import { Invitation, PixelSurface, TeachingOverlay, Ticket } from "./RidePixels";
import { StopReader, type StopPost } from "./StopReader";
import readerStyles from "./reader.module.css";

const CURRENTLY_PLAYING_HASH = "#currently-playing";
const sections = ["devlog", "work", "games"] as const;
const sectionNames = { devlog: "Devlog", work: "Work", games: "Games" };
const stopHint = "Slow down on the right to open a stop.";

export function MallExperience({ content, posts }: { content: CurrentlyPlayingContentType; posts: StopPost[] }) {
  const [state, dispatch] = useReducer(mallExperienceReducer, initialMallExperienceState);
  const scenePort = useRef<SceneCommandPort | null>(null);
  const [stop, setStop] = useState<RoadStop | null>(null);
  const [approach, setApproach] = useState<Extract<SceneEvent, { type: "kiosk-approach" }> | null>(null);
  const [sound, setSound] = useState<{ state: RideAudioState; muted: boolean }>({ state: "off", muted: false });
  const [hint, setHint] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  const section = state.selectedPoi === "currently-playing" ? null : state.selectedPoi;
  const controlModeRef = useRef(state.controlMode);
  const focusOrigin = useRef<HTMLElement | null>(null);
  const tokenControl = useRef<HTMLButtonElement | null>(null);
  const pushedPanelHash = useRef(false);
  const exitRide = useCallback(() => dispatch({ type: "exit-ride" }), []);
  const { phase, bezel, aperture, requestFullscreen, leave } = useRideDoorway(
    state.resumeMode === "driving" && state.runtimeStatus !== "unavailable",
    tokenControl,
    exitRide,
  );
  const insertCoin = () => {
    scenePort.current?.dispatch({ type: "coin-audio" });
    requestFullscreen();
    dispatch({ type: "insert-token" });
  };

  function openSection(id: MagazineSection, origin?: HTMLAnchorElement) {
    window.history.pushState({ stopReader: id }, "", `#${id}`);
    focusOrigin.current = origin ?? null;
    if (!origin) scenePort.current?.dispatch({ type: "park-at-kiosk" });
    setDetail(null);
    dispatch({ type: "open-poi", id, restoreMode: origin ? undefined : "driving" });
  }

  function readDetail(slug: string) {
    window.history.pushState({ stopReader: section, detail: slug }, "", window.location.href);
    setDetail(slug);
  }

  const openArcade = useCallback(
    (origin?: HTMLElement | null, restoreMode?: "attract" | "driving") => {
      focusOrigin.current = origin ?? tokenControl.current;
      dispatch({ type: "open-poi", id: "currently-playing", restoreMode });
    },
    [],
  );

  const closeArcade = useCallback(() => {
    dispatch({ type: "close-poi" });
    if (window.location.hash === CURRENTLY_PLAYING_HASH) {
      if (pushedPanelHash.current) {
        pushedPanelHash.current = false;
        window.history.back();
      } else {
        window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
      }
    }
    window.requestAnimationFrame(() => {
      (focusOrigin.current ?? tokenControl.current)?.focus();
    });
  }, []);

  const openFromLink = useCallback(
    (event: MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault();
      if (window.location.hash !== CURRENTLY_PLAYING_HASH) {
        window.history.pushState(null, "", CURRENTLY_PLAYING_HASH);
        pushedPanelHash.current = true;
      }
      openArcade(event.currentTarget);
    },
    [openArcade],
  );

  const handleSceneEvent = useCallback(
    (event: SceneEvent) => {
      switch (event.type) {
        case "sound-state":
          setSound(event);
          return;
        case "nearby-section":
          setStop(event.id);
          return;
        case "stop-hint":
          setHint(event.visible);
          return;
        case "kiosk-approach":
          setApproach(event);
          return;
        case "runtime-ready":
          dispatch({ type: "runtime-ready" });
          return;
        case "runtime-interrupted":
          dispatch({ type: "runtime-interrupted", reason: event.reason });
          return;
        case "runtime-unavailable":
          dispatch({ type: "runtime-unavailable", reason: event.reason });
          return;
        case "entered-poi":
          if (window.location.hash !== CURRENTLY_PLAYING_HASH) {
            window.history.pushState(null, "", CURRENTLY_PLAYING_HASH);
            pushedPanelHash.current = true;
          }
          openArcade(tokenControl.current, "attract");
          return;
        case "control-mode-changed":
          dispatch({ type: "runtime-control-mode", mode: event.mode });
      }
    },
    [openArcade],
  );

  const syncPanelToHash = useEffectEvent(() => {
    const id = sections.find(name => window.location.hash === `#${name}`);
    if (id) {
      if (window.history.state?.stopReader !== id) {
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
        window.history.pushState({ stopReader: id }, "", `#${id}`);
      }
      const slug = window.history.state?.detail;
      setDetail((id === "games" && slug === "history") || (id === "devlog" && posts.some(post => post.slug === slug)) ? slug : null);
      if (section === id) return;
      if (state.controlMode === "driving") {
        scenePort.current?.dispatch({ type: "park-at-kiosk" });
      } else {
        focusOrigin.current = document.querySelector(`[data-stop-link="${id}"]`);
        bezel.current?.scrollIntoView({ block: "center", behavior: "instant" });
      }
      dispatch({ type: "open-poi", id, restoreMode: state.controlMode === "driving" ? "driving" : undefined });
    } else if (window.location.hash === CURRENTLY_PLAYING_HASH) {
      openArcade(focusOrigin.current);
    } else if (section) {
      dispatch({ type: "close-poi" });
      if (state.resumeMode !== "driving") {
        window.requestAnimationFrame(() => focusOrigin.current?.focus({ preventScroll: true }));
      }
    } else if (state.selectedPoi === "currently-playing") {
      dispatch({ type: "close-poi" });
      window.requestAnimationFrame(() => focusOrigin.current?.focus());
    }
  });

  useEffect(() => {
    syncPanelToHash();
    window.addEventListener("hashchange", syncPanelToHash);
    window.addEventListener("popstate", syncPanelToHash);
    return () => {
      window.removeEventListener("hashchange", syncPanelToHash);
      window.removeEventListener("popstate", syncPanelToHash);
    };
  }, []);

  useLayoutEffect(() => {
    controlModeRef.current = state.controlMode;
    scenePort.current?.dispatch({ type: "set-control-mode", mode: state.controlMode });
  }, [state.controlMode]);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotion = () => scenePort.current?.dispatch({
      type: "set-motion-mode",
      mode: query.matches ? "reduced" : "full",
    });
    syncMotion();
    query.addEventListener("change", syncMotion);
    return () => query.removeEventListener("change", syncMotion);
  }, [state.runtimeStatus]);

  const setScenePort = useCallback((port: SceneCommandPort | null) => {
    scenePort.current = port;
    port?.dispatch({ type: "set-control-mode", mode: controlModeRef.current });
  }, []);

  const displayLink = <a href={CURRENTLY_PLAYING_HASH} onClick={openFromLink}>Open display →</a>;
  const soundEnabled = !sound.muted && sound.state !== "blocked";
  const soundButton = state.runtimeStatus === "ready" && (
    <button
      type="button"
      className={styles.soundButton}
      data-ride-utility="sound"
      aria-label="Sound"
      aria-pressed={soundEnabled}
      aria-description={sound.state === "blocked" ? "Audio blocked. Activate to retry." : undefined}
      onClick={() => scenePort.current?.dispatch({ type: "set-muted", muted: soundEnabled })}
    >
      Sound {sound.muted ? "Off" : sound.state === "blocked" ? "Retry" : sound.state === "starting" ? "…" : "On"}
    </button>
  );
  const activeStop = phase === "playing" && state.controlMode === "driving" ? stop : null;
  const kioskOpen = activeStop !== null && activeStop !== "lookout";
  const attractPaused = state.controlMode === "paused" && state.resumeMode === "attract";
  const showAttractControls = state.runtimeStatus !== "unavailable" && (state.controlMode === "attract" || attractPaused);
  const status = state.runtimeStatus === "ready"
    ? state.controlMode === "driving"
      ? "RIDE ACTIVE"
      : attractPaused ? "Preview paused" : "Ride ready"
    : state.runtimeStatus === "unavailable"
      ? "RIDE UNAVAILABLE"
      : state.runtimeStatus === "recovering"
        ? (state.runtimeMessage ?? "RESTORING RIDE")
        : "LOADING RIDE";

  return (
    <main className={styles.page}>
      <svg className={styles.stickerFilterDefs} aria-hidden="true" focusable="false">
        <filter id="mall-sticker-cutout" x="-25%" y="-25%" width="170%" height="180%" colorInterpolationFilters="sRGB">
          <feMorphology in="SourceAlpha" operator="dilate" radius="2.5" result="outlineMask" />
          <feFlood floodColor="var(--paper)" result="outlineColor" />
          <feComposite in="outlineColor" in2="outlineMask" operator="in" result="outline" />
          <feOffset in="outlineMask" dx="6" dy="7" result="shadowMask" />
          <feFlood floodColor="var(--ink)" result="shadowColor" />
          <feComposite in="shadowColor" in2="shadowMask" operator="in" result="shadow" />
          <feMerge>
            <feMergeNode in="shadow" />
            <feMergeNode in="outline" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </svg>

      <header className={styles.header}>
        <div className={styles.utilityRail}>
          <Link href="/">It&apos;s Meio.(The)Dev</Link>
        </div>
        <span className={styles.headerRule} aria-hidden="true" />
        <nav className={styles.navGrid} aria-label="Site">
          <div className={styles.navPlate}>
            <span className={styles.navUnderplate} aria-hidden="true" />
            <Link className={`${styles.navLink} ${styles.navWork}`} href="/">
              <span className={styles.playerBadge}>1P</span>
              <strong>Work</strong>
              <small>仕事 / WORK WING</small>
            </Link>
          </div>
          <div className={styles.navPlate}>
            <span className={styles.navUnderplate} aria-hidden="true" />
            <a className={`${styles.navLink} ${styles.navPlaying}`} href={CURRENTLY_PLAYING_HASH} onClick={openFromLink}>
              <span className={styles.playerBadge}>2P</span>
              <strong>Playing</strong>
              <small>現在プレイ中 / NOW PLAYING</small>
            </a>
          </div>
          <div className={styles.navPlate}>
            <span className={styles.navUnderplate} aria-hidden="true" />
            <a className={`${styles.navLink} ${styles.navResume}`} href="https://www.linkedin.com/in/meio/">
              <span className={styles.playerBadge}>3P</span>
              <strong>Résumé</strong>
              <small>履歴書 / CV</small>
            </a>
          </div>
          <div className={styles.navPlate}>
            <span className={styles.navUnderplate} aria-hidden="true" />
            <a className={`${styles.navLink} ${styles.navGithub}`} href="https://github.com/meio-v">
              <span className={styles.playerBadge}>4P</span>
              <strong>GitHub</strong>
              <small>ソースコード / SOURCE</small>
            </a>
          </div>
        </nav>
      </header>

      <section className={styles.hero} aria-labelledby="mall-heading">
        <span className={styles.heroPolygon} aria-hidden="true" />
        <span className={styles.heroTone} aria-hidden="true" />
        <span className={styles.sectionNumber} data-number="01" aria-hidden="true">01</span>
        <h1 id="mall-heading" className={styles.wordmark}>
          <span>It&apos;s Meio.</span>
          <span>(The)<b>Dev</b></span>
        </h1>
        <div className={styles.greeting}>
          <div className={styles.speaker}>
            <Image
              className={`${styles.pageSticker} ${styles.meioSticker}`}
              src="/mall/stickers/hero-red-c.png"
              alt=""
              width={1254}
              height={1254}
              sizes="(max-width: 760px) 46vw, 320px"
              draggable={false}
            />
          </div>
          <div className={styles.welcomeStage}>
            <span className={styles.welcomeUnderplate} aria-hidden="true" />
            <div className={styles.welcome}>
              <span className={styles.welcomeTone} aria-hidden="true" />
              <p>
                Hey! How are you? I hope you&apos;re having a great day. Welcome to my website.
                It has things I like—mostly games, tech, passing hobbies, and personal stuff.
                If you like those things, I recommend looking around.
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className={styles.ticker} aria-hidden="true">
        <div>
          <span>Welcome to my website ★ Look around ★ ようこそ ★ It&apos;s Meio.(The)Dev ★ </span>
          <span>Welcome to my website ★ Look around ★ ようこそ ★ It&apos;s Meio.(The)Dev ★ </span>
        </div>
      </div>

      <section className={styles.rideSection} aria-label="Playable mall wing">
        <span className={`${styles.sectionNumber} ${styles.rideNumber}`} data-number="02" aria-hidden="true">02</span>
        <Image
          className={`${styles.rideSticker} ${styles.janitorSticker}`}
          src="/mall/stickers/mascot-janitor.png"
          alt=""
          width={1344}
          height={1344}
          sizes="(max-width: 760px) 96px, 224px"
          draggable={false}
        />
        <Image
          className={`${styles.rideSticker} ${styles.mopedSticker}`}
          src="/mall/stickers/moped.png"
          alt=""
          width={768}
          height={702}
          aria-hidden="true"
          draggable={false}
        />
        <Image
          className={`${styles.rideSticker} ${styles.vendoSticker}`}
          src="/mall/stickers/vendo.png"
          alt=""
          width={576}
          height={768}
          aria-hidden="true"
          draggable={false}
        />
        <div className={styles.rideSectionInner}>
          <div className={styles.cabinetStage}>
            <div className={styles.cabinetStatusBar}>
              <p className={state.runtimeStatus === "ready" ? styles.visuallyHidden : styles.rideStatus} aria-live="polite">
                {status}
              </p>
              {phase === "idle" && showAttractControls && soundButton}
              {showAttractControls && (
                <button
                  type="button"
                  className={styles.pauseButton}
                  disabled={state.runtimeStatus !== "ready"}
                  onClick={() => dispatch({ type: attractPaused ? "resume-attract" : "pause-attract" })}
                >
                  {attractPaused ? "Resume" : "Pause"}
                </button>
              )}
            </div>
            <div className={styles.rideFrame} data-phase={phase}>
              <div className={styles.bezel} ref={bezel}>
                <span className={styles.aperture} ref={aperture} aria-hidden="true" />
                <Image
                  className={styles.cabinetArt}
                  src="/mall/cabinet/cabinet-c.png"
                  alt=""
                  width={1024}
                  height={1557}
                  sizes="(max-width: 864px) 100vw, 864px"
                  draggable={false}
                />
                <h2 className={styles.cabinetMarquee}>RIDE WITH ME</h2>
              </div>
              <PixelSurface expanded={phase !== "idle"} driving={phase === "playing" && state.controlMode === "driving"}>
              <div className={`${styles.aperture} ${styles.screenViewport}`} data-reading={!!section}>
                <span
                  className={styles.visuallyHidden}
                  role="img"
                  aria-label="Third-person scooter ride along Manila Bay"
                />
                <MallSceneSlot
                  featuredTitle={content.current?.title ?? null}
                  onEvent={handleSceneEvent}
                  onPortReady={setScenePort}
                >
                  {phase === "playing" && sections.map(id => (
                    <Image key={id} className={styles.balloon} data-balloon={id}
                      hidden={approach?.id !== id || kioskOpen} alt="" width={1738} height={834}
                      src={`/mall/bay/${id}-bubble.png`} loading="eager" unoptimized draggable={false} />
                  ))}
                  {activeStop && (
                    <div className={styles.roadStop} data-road-stop={kioskOpen ? "kiosk" : "lookout"} aria-live="polite">
                      {activeStop === "lookout" ? (
                        <>
                          <button type="button" onClick={() => scenePort.current?.dispatch({ type: "reset-ride" })}>Ride again</button>
                          <button type="button" onClick={leave}>Exit</button>
                        </>
                      ) : (
                        <button type="button" onClick={() => openSection(activeStop)}>Open {sectionNames[activeStop]}</button>
                      )}
                    </div>
                  )}
                  {phase === "playing" && !section && <div className={styles.rideDisplay} data-ride-utility="display">{displayLink}</div>}
                  {phase === "playing" && !section && soundButton}
                  {hint && !section && <p className={readerStyles.hint} data-stop-hint="">{stopHint}</p>}
                </MallSceneSlot>
                {phase === "playing" && <TeachingOverlay hideGuide={kioskOpen || !!approach?.coversGuide} />}
                {phase === "idle" && state.runtimeStatus === "ready" && showAttractControls && !state.selectedPoi && (
                  <Invitation control={tokenControl} paused={attractPaused} start={insertCoin} />
                )}
              </div>
              {phase !== "idle" && !section && <Ticket leave={leave} />}
              </PixelSurface>
              <button
                type="button"
                className={styles.coinUnit}
                disabled={!showAttractControls || state.runtimeStatus !== "ready" || !!state.selectedPoi}
                aria-label="Insert coin to start ride. Free play."
                aria-describedby="ride-controls-help"
                onClick={insertCoin}
              />
            </div>
            <p id="ride-controls-help" className={styles.visuallyHidden}>
              Drive with WASD or the arrow keys. Hold S or down to brake. R resets. Escape exits.
              {stopHint} Tab to its Open button.
              On touchscreens, hold GO, steer left or right and hold BRAKE to stop.
            </p>
            <nav className={readerStyles.links} aria-label="Ride stops">
              {sections.map(id => <a key={id} data-stop-link={id} href={`#${id}`} onClick={event => {
                if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                event.preventDefault();
                openSection(id, event.currentTarget);
              }}>{sectionNames[id]}</a>)}
            </nav>
          </div>
        </div>
      </section>

      <section id="currently-playing" className={styles.kiosk} tabIndex={-1} aria-labelledby="currently-playing-title">
        <span className={`${styles.sectionNumber} ${styles.kioskNumber}`} data-number="03" aria-hidden="true">03</span>
        <div className={styles.kioskInner}>
          <div className={styles.kioskServiceStrip} aria-hidden="true"><span>03 / POSTER WALL</span><span>CABINET 01</span></div>
          <div className={styles.kioskScreenStage}>
            <Image
              className={styles.playstationSticker}
              src="/mall/stickers/playstation.png"
              alt=""
              width={768}
              height={768}
              aria-hidden="true"
              draggable={false}
            />
            <div className={styles.kioskScreen}>
              <span className={styles.kanaRail} aria-hidden="true">現在プレイ中</span>
              <div className={styles.kioskHeading}>
                <h2 id="currently-playing-title"><span>Currently</span><span>Playing</span></h2>
                {phase !== "playing" && displayLink}
              </div>
              <CurrentlyPlayingContent content={content} compact />
            </div>
          </div>
          <Image
            className={`${styles.pageSticker} ${styles.helmetSticker}`}
            src="/mall/stickers/doodles/moped-helmet.png"
            alt=""
            width={434}
            height={515}
            aria-hidden="true"
            draggable={false}
          />
          <Image
            className={`${styles.pageSticker} ${styles.memoryCardSticker}`}
            src="/mall/stickers/doodles/memory-card.png"
            alt=""
            width={1254}
            height={1254}
            aria-hidden="true"
            draggable={false}
          />
          <div className={styles.visitorNote} aria-hidden="true">
            <span>THANK YOU FOR VISIT — PLEASE ENJOY LOOKING</span>
            <small>ごゆっくりどうぞ</small>
          </div>
        </div>
      </section>

      <footer className={styles.footer}>
        <span>It&apos;s Meio.(The)Dev</span>
        <nav aria-label="Footer">
          <Link href="/mall/magazine">Magazine</Link>
          <Link href="/">Work</Link>
          <a href={CURRENTLY_PLAYING_HASH} onClick={openFromLink}>Playing</a>
          <a href="https://www.linkedin.com/in/meio/">Résumé</a>
          <a href="https://github.com/meio-v">GitHub</a>
        </nav>
      </footer>

      <CurrentlyPlayingDialog content={content} open={state.selectedPoi === "currently-playing"} onRequestClose={closeArcade} />
      {section && <StopReader key={section} section={section} label={sectionNames[section]} posts={posts} content={content}
        riding={state.resumeMode === "driving" && state.runtimeStatus !== "unavailable"} detail={detail}
        readDetail={readDetail} close={() => window.history.go(detail ? -2 : -1)} />}
    </main>
  );
}
