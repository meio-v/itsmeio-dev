import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { leadOf } from "./lead.ts";

const post = (slug: string) => readFileSync(new URL(`../../../content/posts/${slug}.mdx`, import.meta.url), "utf8").replace(/^---[\s\S]*?---\s*/, "");

test("the reflective post previews its two upright opening paragraphs, cut at a sentence", () => {
  const lead = leadOf(post("creating-in-the-age-of-ai"), "x");
  const [first, second] = lead.split("\n\n");
  assert.match(first, /^Today is February 17/);
  assert.match(first, /\[Multiply\]\(https:\/\/en\.wikipedia\.org\/wiki\/Multiply_\(website\)\)\.$/);
  assert.ok(second.startsWith("Back then") && second.endsWith("younger version of myself!"), second);
  assert.ok(!lead.includes("*"));
});

test("the first post stops at its first heading", () => {
  assert.equal(leadOf(post("building-this-blog"), "x"), "I've just deployed my website. I'll be using this space to add dev notes and just dump everything on my head. Maybe we will teach each other something.");
});

test("pictures are skipped and an empty body falls back to the excerpt", () => {
  assert.equal(leadOf("![a](b.png)\n\nHello there.", "x"), "Hello there.");
  assert.equal(leadOf("## Heading only", "The excerpt."), "The excerpt.");
});
