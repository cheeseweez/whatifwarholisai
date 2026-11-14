// Daily food scout.
// Finds the English-language #mukbang videos with the most views in the last
// 24 hours, has Claude name the food in each title, and ranks foods by total
// views. Writes data/scout/YYYY-MM-DD.json (Pacific date).
//
// Run: npm run scout
// Keys live in .env (git-ignored): YOUTUBE_API_KEY, ANTHROPIC_API_KEY.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENV_PATH = path.join(ROOT, ".env");
if (fs.existsSync(ENV_PATH)) process.loadEnvFile(ENV_PATH);

const SEARCH_QUERY = "#mukbang";
const WINDOW_HOURS = 24;
const MAX_RESULTS = 50; // the most one YouTube search returns; costs 100 units either way
const CANDIDATES = 3;
const MODEL = "claude-opus-5-5";

const HISTORY_PATH = path.join(ROOT, "data", "history.json");
const OUT_DIR = path.join(ROOT, "data", "scout");

// ---- YouTube ------------------------------------------------------------

async function youtube(endpoint, params) {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) throw new Error("YOUTUBE_API_KEY is missing from .env");
  const url = new URL(`https://www.googleapis.com/youtube/v3/${endpoint}`);
  for (const [k, v] of Object.entries({ ...params, key })) url.searchParams.set(k, v);
  const res = await fetch(url);
  const data = await res.json();
  if (data.error) throw new Error(`YouTube ${endpoint}: ${data.error.message}`);
  return data;
}

async function fetchVideos(start, end) {
  const search = await youtube("search", {
    part: "snippet",
    q: SEARCH_QUERY,
    type: "video",
    order: "viewCount",
    maxResults: MAX_RESULTS,
    relevanceLanguage: "en",
    publishedAfter: start.toISOString(),
    publishedBefore: end.toISOString(),
  });
  const ids = search.items.map((item) => item.id.videoId);
  if (ids.length === 0) return [];

  const details = await youtube("videos", { part: "snippet,statistics", id: ids.join(",") });
  return details.items.map((v) => ({
    id: v.id,
    url: `https://www.youtube.com/watch?v=${v.id}`,
    title: v.snippet.title,
    channel: v.snippet.channelTitle,
    publishedAt: v.snippet.publishedAt,
    language: v.snippet.defaultAudioLanguage || v.snippet.defaultLanguage || null,
    views: Number(v.statistics.viewCount) || 0,
  }));
}

// relevanceLanguage is only a preference. Also drop videos whose creator
// declared a non-English language; videos with no declared language stay.
const isEnglishOrUnset = (v) => !v.language || v.language.toLowerCase().startsWith("en");

// ---- Claude: name the food in each title ---------------------------------

const hasAnthropicCredentials = () =>
  Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

const LabelsSchema = z.object({
  labels: z.array(
    z.object({
      index: z.number().int(),
      food: z.string().nullable(),
    }),
  ),
});

const INSTRUCTIONS = `You will read numbered YouTube video titles from mukbang (eating show) videos.
For each title, name the one main food being eaten, in plain English, in Title Case.

- Use a common name a general reader would recognize, like "Fried Chicken", "Buldak Noodles", "Seblak", "Sour Gummies".
- Keep a brand only when the brand is how people know the dish, like "Buldak Noodles". Otherwise use the generic food.
- Give the same food the same name every time, so totals add up.
- If a title names several foods, pick the one the video is mainly about.
- If the title names no food you can identify, return null. Do not guess from the creator's name or hashtags like #asmr.

Return one label for every title, using its number as the index.`;

async function labelFoods(videos) {
  const client = new Anthropic();
  const list = videos.map((v, i) => `${i}. ${v.title}`).join("\n");

  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(LabelsSchema) },
    messages: [{ role: "user", content: `${INSTRUCTIONS}\n\nTitles:\n${list}` }],
  });

  if (response.stop_reason === "refusal") {
    throw new Error(`Claude declined the request (${response.stop_details?.category ?? "no category"}).`);
  }
  if (!response.parsed_output) {
    throw new Error(`Claude's answer could not be read (stop reason: ${response.stop_reason}).`);
  }

  const byIndex = new Map(response.parsed_output.labels.map((l) => [l.index, l.food]));
  return videos.map((v, i) => ({ ...v, food: byIndex.get(i) ?? null }));
}

// ---- Ranking ------------------------------------------------------------

function rankFoods(labelled) {
  const foods = new Map();
  for (const v of labelled) {
    if (!v.food) continue;
    const key = v.food.trim().toLowerCase();
    const entry = foods.get(key) ?? { food: v.food.trim(), views: 0, videos: [] };
    entry.views += v.views;
    entry.videos.push(v);
    foods.set(key, entry);
  }
  return [...foods.values()]
    .sort((a, b) => b.views - a.views)
    .map((f) => {
      const top = [...f.videos].sort((a, b) => b.views - a.views)[0];
      return {
        food: f.food,
        views: f.views,
        videoCount: f.videos.length,
        topVideo: { title: top.title, channel: top.channel, url: top.url, views: top.views },
      };
    });
}

function addRepeatReminders(candidates) {
  let history = { days: [] };
  try {
    history = JSON.parse(fs.readFileSync(HISTORY_PATH, "utf8"));
  } catch {
    // no history yet
  }
  return candidates.map((c) => {
    const earlier = (history.days ?? []).filter(
      (d) => d.food && d.food.toLowerCase() === c.food.toLowerCase(),
    );
    return earlier.length
      ? { ...c, printedBefore: earlier.map((d) => ({ day: d.day, date: d.date })) }
      : c;
  });
}

// ---- Main ---------------------------------------------------------------

const pacificDate = (d) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(d);

async function main() {
  const end = new Date();
  const start = new Date(end.getTime() - WINDOW_HOURS * 3600 * 1000);

  const all = await fetchVideos(start, end);
  const english = all.filter(isEnglishOrUnset);
  console.log(`YouTube: ${all.length} videos, ${english.length} kept after the language filter.`);

  const result = {
    date: pacificDate(end),
    window: { start: start.toISOString(), end: end.toISOString() },
    fetchedAt: new Date().toISOString(),
    query: SEARCH_QUERY,
    quotaUnits: 101,
    model: null,
    candidates: [],
    titles: english.map((v) => ({ ...v, food: null })),
    dropped: all.filter((v) => !isEnglishOrUnset(v)).map((v) => ({ title: v.title, language: v.language })),
  };

  if (!hasAnthropicCredentials()) {
    console.log("No Anthropic key in .env, so titles were saved without food names.");
  } else {
    const labelled = await labelFoods(english);
    result.model = MODEL;
    result.titles = labelled;
    result.candidates = addRepeatReminders(rankFoods(labelled).slice(0, CANDIDATES));
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const outPath = path.join(OUT_DIR, `${result.date}.json`);
  fs.writeFileSync(outPath, JSON.stringify(result, null, 2) + "\n");

  result.candidates.forEach((c, i) => {
    const repeat = c.printedBefore ? `  (printed before: Day ${c.printedBefore.map((p) => p.day).join(", ")})` : "";
    console.log(`${i + 1}. ${c.food}: ${c.views.toLocaleString()} views${repeat}`);
    console.log(`   top video: ${c.topVideo.title} (${c.topVideo.views.toLocaleString()})`);
  });
  console.log(`Saved ${path.relative(ROOT, outPath)}`);
}

main().catch((err) => {
  console.error(`Scout failed: ${err.message}`);
  process.exit(1);
});
