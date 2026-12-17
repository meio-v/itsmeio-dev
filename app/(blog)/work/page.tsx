import type { Metadata } from "next";
import { Tag } from "@/app/_components/Tag";
import { bio, linkedIn, PROJECTS } from "@/content/work";
import { SectionTitle } from "../_components/PostCard";
import { WorkIcon } from "../_components/icons";
import styles from "../blog.module.css";

export const metadata: Metadata = { title: "Work — itsmeio.dev" };

export default function Work() {
  return (
    <>
      <SectionTitle>Work</SectionTitle>
      <section className={styles.note} data-reveal-item>
        <p>{bio}</p>
        <p>
          <a href={linkedIn} target="_blank" rel="noopener noreferrer">LinkedIn ↗</a>
          {" · "}
          <a href="https://github.com/meio-v" target="_blank" rel="noopener noreferrer">GitHub ↗</a>
        </p>
      </section>
      {PROJECTS.map((project, i) => (
        <article key={project.title} className={styles.card} data-reveal-item>
          <header className={styles.cardHeader}>
            <WorkIcon className={styles.postIcon} />
            <h2 className={styles.cardTitle}>{project.title}</h2>
            <p className={styles.cardMeta}><span>0{i + 1}</span></p>
          </header>
          <div className={styles.cardBody}>
            <p className={styles.lead}>{project.spotlight ?? project.description}</p>
            <div className={styles.cardFoot}>
              <div className={styles.tags}>
                {project.tags.map((tag) => <Tag key={tag}>{tag}</Tag>)}
              </div>
            </div>
          </div>
        </article>
      ))}
    </>
  );
}
