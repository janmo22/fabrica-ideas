#!/usr/bin/env node
// Uso: node --env-file=.env scripts/apify-pinterest.mjs "<searchQuery>" "<moodBoardUrl>" [outputDir] [totalPins]
// Modo C hibrido: 60% pins del tablero mood del user + 40% exploracion libre.
// Si moodBoardUrl vacio => 100% exploracion.
import { writeFile, mkdir } from 'node:fs/promises';

const TOKEN = process.env.APIFY_TOKEN;
if (!TOKEN) {
  console.error('[Pinterest] ERROR: APIFY_TOKEN no encontrado. Revisa .env');
  process.exit(1);
}

const [query, moodBoardUrl = '', outputDir = './output/default', totalPinsArg = '12'] = process.argv.slice(2);
if (!query) {
  console.error('Uso: apify-pinterest.mjs "<query>" "<moodBoardUrl>" [outputDir] [totalPins]');
  process.exit(1);
}

const totalPins = parseInt(totalPinsArg, 10);
const hasMood = Boolean(moodBoardUrl && moodBoardUrl.trim());
const moodPins = hasMood ? Math.round(totalPins * 0.6) : 0;
const explorePins = totalPins - moodPins;

async function runActor(input) {
  const url = `https://api.apify.com/v2/acts/automation-lab~pinterest-scraper/run-sync-get-dataset-items?token=${TOKEN}&memory=2048&timeout=300`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input)
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Pinterest ${res.status}: ${text.slice(0, 500)}`);
  }
  return res.json();
}

function normalizePin(p, source) {
  return {
    source,
    id: p.id || p.pinId,
    title: p.title || p.pinTitle || '',
    description: p.description || p.pinDescription || '',
    altText: p.altText || p.alt_text || p.title || '',
    imageUrl: p.imageUrl || p.image?.url || p.images?.orig?.url || p.images?.['originals']?.url || '',
    thumbnailUrl: p.thumbnailUrl || p.image?.thumbnailUrl || p.images?.['236x']?.url || '',
    dominantColor: p.dominantColor || p.dominant_color || p.image?.dominantColor || '#cccccc',
    saveCount: p.saveCount || p.repinCount || p.stats?.saves || 0,
    creatorUsername: p.creatorUsername || p.pinner?.username || p.author?.username || '',
    boardName: p.boardName || p.board?.name || '',
    url: p.url || p.pinUrl || (p.id ? `https://www.pinterest.com/pin/${p.id}/` : ''),
    raw: p
  };
}

console.log(`[Pinterest] query="${query}" · moodPins=${moodPins} · explorePins=${explorePins}`);
const start = Date.now();

const results = [];

if (moodPins > 0) {
  console.log(`[Pinterest] Tablero mood: ${moodBoardUrl}`);
  try {
    const moodResults = await runActor({
      boardUrls: [moodBoardUrl],
      maxItemsPerQuery: Math.max(moodPins * 2, 20)
    });
    const valid = moodResults.filter(p => p.imageUrl || p.image?.url || p.images?.orig?.url);
    results.push(...valid.slice(0, moodPins).map(p => normalizePin(p, 'mood')));
    console.log(`[Pinterest] ${results.length}/${moodPins} pins del mood.`);
  } catch (e) {
    console.error(`[Pinterest] Mood scrape fallo: ${e.message}. Seguimos con exploracion.`);
  }
}

if (explorePins > 0) {
  console.log(`[Pinterest] Exploracion: "${query}"`);
  try {
    const exploreResults = await runActor({
      searchQueries: [query],
      maxItemsPerQuery: Math.max(explorePins * 2, 20)
    });
    const valid = exploreResults.filter(p => p.imageUrl || p.image?.url || p.images?.orig?.url);
    const moodIds = new Set(results.map(r => r.id));
    const unique = valid.filter(p => !moodIds.has(p.id || p.pinId));
    const sliced = unique.slice(0, explorePins).map(p => normalizePin(p, 'explore'));
    results.push(...sliced);
    console.log(`[Pinterest] +${sliced.length} pins de exploracion.`);
  } catch (e) {
    console.error(`[Pinterest] Explore scrape fallo: ${e.message}`);
  }
}

const elapsed = ((Date.now() - start) / 1000).toFixed(1);
console.log(`[Pinterest] OK — ${results.length} pins totales en ${elapsed}s`);

if (results.length === 0) {
  console.error('[Pinterest] No se obtuvo ningun pin. Aborto.');
  process.exit(1);
}

await mkdir(outputDir, { recursive: true });
const outPath = `${outputDir}/raw-pinterest.json`;
await writeFile(outPath, JSON.stringify(results, null, 2));
console.log(`[Pinterest] Guardado: ${outPath}`);
