// One-off backfill: the #1 #mukbang food for every day from 2025-11-15 to 2026-11-16.
//
// A year of one-search-per-day would need 36,500 YouTube quota units (limit is
// 10,000/day), so this searches one week at a time instead: the top 50 English
// #mukbang videos published that week, by views, grouped by their publish day.
// A quiet day can be missing or have no food. Views are lifetime views as of the
// run, not views in the first 24 hours, and deleted videos are gone.
//
// Run: node scout/backfill-year.mjs
// Writes data/backfill/year.json and data/backfill/year.csv.
// YouTube results are cached in data/backfill/raw.json, so a rerun spends no quota.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENV_PATH = path.join(ROOT, ".env");
if (fs.existsSync(ENV_PATH)) process.loadEnvFile(ENV_PATH);

const FIRST_DAY = "2025-11-15";
const LAST_DAY = "2026-11-16";
const WINDOW_DAYS = 7;
const MODEL = "claude-opus-5-5";
const LABEL_BATCH = 150;

const OUT_DIR = path.join(ROOT, "data", "backfill");
const RAW_PATH = path.join(OUT_DIR, "raw.json");

// ---- Dates (Pacific) ------------------------------------------------------

const pacificDate = (d) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(d);

// Midnight Pacific for a YYYY-MM-DD date, as a UTC Date.
function pacificMidnight(day) {
  for (const offset of [8, 7]) {
    const d = new Date(`${day}T${String(offset).padStart(2, "0")}:00:00Z`);
    if (pacificDate(d) === day && pacificDate(new Date(d.getTime() - 1)) !== day) return d;
  }
  throw new Error(`Could not find midnight Pacific for ${day}`);
}

function addDays(day, n) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function allDays() {
  const days = [];
  for (let d = FIRST_DAY; d <= LAST_DAY; d = addDays(d, 1)) days.push(d);
  return days;
}

// ---- YouTube --------------------------------------------------------------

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

async function fetchWindow(start, end) {
  const search = await youtube("search", {
    part: "snippet",
    q: "#mukbang",
    type: "video",
    order: "viewCount",
    maxResults: 50,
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

const isEnglishOrUnset = (v) => !v.language || v.language.toLowerCase().startsWith("en");

async function loadOrFetchVideos() {
  const cache = fs.existsSync(RAW_PATH) ? JSON.parse(fs.readFileSync(RAW_PATH, "utf8")) : { windows: {} };
  const days = allDays();
  for (let i = 0; i < days.length; i += WINDOW_DAYS) {
    const first = days[i];
    const last = days[Math.min(i + WINDOW_DAYS, days.length) - 1];
    const key = `${first}_${last}`;
    if (cache.windows[key]) continue;
    const start = pacificMidnight(first);
    const end = pacificMidnight(addDays(last, 1));
    const videos = await fetchWindow(start, end);
    cache.windows[key] = { fetchedAt: new Date().toISOString(), videos };
    fs.writeFileSync(RAW_PATH, JSON.stringify(cache, null, 2) + "\n");
    console.log(`${key}: ${videos.length} videos`);
  }
  return cache;
}

// ---- Claude: name the food in each title ------------------------------------

const LabelsSchema = z.object({
  labels: z.array(z.object({ index: z.number().int(), food: z.string().nullable() })),
});

const INSTRUCTIONS = `You will read numbered YouTube video titles from mukbang (eating show) videos.
For each title, name the one main food being eaten, in plain English, in Title Case.

- Use a common name a general reader would recognize, like "Fried Chicken", "Buldak Noodles", "Seblak", "Sour Gummies".
- Keep a brand only when the brand is how people know the dish, like "Buldak Noodles". Otherwise use the generic food.
- Give the same food the same name every time, so totals add up.
- If a title names several foods, pick the one the video is mainly about.
- If the title names no food you can identify, return null. Do not guess from the creator's name or hashtags like #asmr.

Return one label for every title, using its number as the index.`;

async function labelBatch(client, videos) {
  const list = videos.map((v, i) => `${i}. ${v.title}`).join("\n");
  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(LabelsSchema) },
    messages: [{ role: "user", content: `${INSTRUCTIONS}\n\nTitles:\n${list}` }],
  });
  if (response.stop_reason === "refusal") throw new Error("Claude declined the request.");
  if (!response.parsed_output) throw new Error(`Claude's answer could not be read (${response.stop_reason}).`);
  const byIndex = new Map(response.parsed_output.labels.map((l) => [l.index, l.food]));
  return videos.map((v, i) => ({ ...v, food: byIndex.get(i) ?? null }));
}

async function labelAll(cache, videos) {
  cache.labels ??= {};
  const todo = videos.filter((v) => !(v.id in cache.labels));
  if (todo.length) {
    const client = new Anthropic();
    for (let i = 0; i < todo.length; i += LABEL_BATCH) {
      const labelled = await labelBatch(client, todo.slice(i, i + LABEL_BATCH));
      for (const v of labelled) cache.labels[v.id] = v.food;
      fs.writeFileSync(RAW_PATH, JSON.stringify(cache, null, 2) + "\n");
      console.log(`Labelled ${Math.min(i + LABEL_BATCH, todo.length)} of ${todo.length} titles`);
    }
  }
  return videos.map((v) => ({ ...v, food: cache.labels[v.id] ?? null }));
}

// ---- Rank per day ----------------------------------------------------------

function topFoodPerDay(labelled) {
  const byDay = new Map(allDays().map((d) => [d, []]));
  for (const v of labelled) byDay.get(pacificDate(new Date(v.publishedAt)))?.push(v);

  return [...byDay.entries()].map(([date, videos], i) => {
    const foods = new Map();
    for (const v of videos) {
      if (!v.food) continue;
      const key = v.food.trim().toLowerCase();
      const entry = foods.get(key) ?? { food: v.food.trim(), views: 0, videos: [] };
      entry.views += v.views;
      entry.videos.push(v);
      foods.set(key, entry);
    }
    const ranked = [...foods.values()].sort((a, b) => b.views - a.views);
    const top = ranked[0];
    const topVideo = top && [...top.videos].sort((a, b) => b.views - a.views)[0];
    return {
      day: i + 1,
      date,
      food: top?.food ?? null,
      views: top?.views ?? 0,
      videoCount: top?.videos.length ?? 0,
      videosThatDay: videos.length,
      topVideo: topVideo
        ? { title: topVideo.title, channel: topVideo.channel, url: topVideo.url, views: topVideo.views }
        : null,
      runnersUp: ranked.slice(1, 3).map((f) => ({ food: f.food, views: f.views })),
    };
  });
}

// ---- Main ------------------------------------------------------------------

const csvCell = (s) => `"${String(s ?? "").replaceAll('"', '""')}"`;

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const cache = await loadOrFetchVideos();

  const seen = new Set();
  const videos = Object.values(cache.windows)
    .flatMap((w) => w.videos)
    .filter((v) => isEnglishOrUnset(v) && !seen.has(v.id) && seen.add(v.id));
  console.log(`${videos.length} English videos across ${Object.keys(cache.windows).length} weeks`);

  const labelled = await labelAll(cache, videos);
  const days = topFoodPerDay(labelled);

  const result = {
    note:
      "Weekly windows: top 50 English #mukbang videos per week by views, grouped by Pacific publish day. " +
      "Views are lifetime views at fetch time. Deleted videos are absent.",
    from: FIRST_DAY,
    to: LAST_DAY,
    model: MODEL,
    builtAt: new Date().toISOString(),
    days,
  };
  fs.writeFileSync(path.join(OUT_DIR, "year.json"), JSON.stringify(result, null, 2) + "\n");

  const rows = [["day", "date", "food", "views", "top_video", "channel", "url"]];
  for (const d of days) {
    rows.push([d.day, d.date, d.food, d.views, d.topVideo?.title, d.topVideo?.channel, d.topVideo?.url]);
  }
  fs.writeFileSync(path.join(OUT_DIR, "year.csv"), rows.map((r) => r.map(csvCell).join(",")).join("\n") + "\n");

  const withFood = days.filter((d) => d.food).length;
  console.log(`${days.length} days, ${withFood} with a food. Saved data/backfill/year.json and year.csv`);
}

main().catch((err) => {
  console.error(`Backfill failed: ${err.message}`);
  process.exit(1);
});
