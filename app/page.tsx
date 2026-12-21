import type { Metadata } from "next";
import "@fontsource/bricolage-grotesque/600.css";
import "@fontsource/bricolage-grotesque/700.css";
import "@fontsource/bricolage-grotesque/800.css";
import "@fontsource/dotgothic16/400.css";
import { HeroExperience } from "./_hero/HeroExperience";

export const metadata: Metadata = {
  title: "it's meio the dev",
  description: "it's meio the dev — gamedev · creative · tech",
};

export default function Home() {
  return <HeroExperience />;
}
