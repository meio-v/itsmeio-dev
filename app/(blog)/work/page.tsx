import type { Metadata } from "next";
import { bio, linkedIn, PROJECTS } from "@/content/work";
import { Bar, tagList } from "../_components/PostCard";
import { Sprite } from "../_components/icons";
import styles from "../blog.module.css";

export const metadata: Metadata = { title: "Work — itsmeio.dev" };

export default function Work() {
  return (
    <>
      <Bar ja="仕事">Work</Bar>
      <section className={styles.block} data-reveal-item>
        <p className={styles.plain}>{bio}</p>
        <p className={styles.plain}>
          <a href={linkedIn} target="_blank" rel="noopener noreferrer">LinkedIn ↗</a>
          {" · "}
          <a href="https://github.com/meio-v" target="_blank" rel="noopener noreferrer">GitHub ↗</a>
        </p>
      </section>
      {PROJECTS.map((project) => (
        <article key={project.title} className={styles.entry} data-reveal-item>
          <header className={styles.entryHead}>
            <Sprite name="case" className={styles.entryIcon} />
            <h2 className={`${styles.entryTitle} ${styles.plainTitle}`}>{project.title}</h2>
          </header>
          <div className={styles.entryBody}>
            <p>{project.spotlight ?? project.description}</p>
          </div>
          <div className={styles.actions}>
            <span className={styles.tags}>Tags: {tagList(project.tags)}</span>
          </div>
        </article>
      ))}
    </>
  );
}
