#!/usr/bin/env node
// Uso: node --env-file=.env scripts/apify-tiktok.mjs "keyword1,keyword2" [maxItems] [outputDir]
// Actor: clockworks/tiktok-scraper ($1.70/1000)
import { writeFile, mkdir } from 'node:fs/promises';

const TOKEN = process.env.APIFY_TOKEN;
if (!TOKEN) {
  console.error('[TikTok] ERROR: APIFY_TOKEN no encontrado. Revisa .env');
  process.exit(1);
}

const [keywordsArg, maxResultsArg = '30', outputDir = './output/default'] = process.argv.slice(2);
if (!keywordsArg) {
  console.error('Uso: apify-tiktok.mjs "keyword1,keyword2" [maxItems] [outputDir]');
  process.exit(1);
}

const keywords = keywordsArg.split(',').map(k => k.trim()).filter(Boolean);
const maxItems = parseInt(maxResultsArg, 10);

const input = {
  searchQueries: keywords,
  resultsPerPage: maxItems,
  shouldDownloadVideos: false,
  shouldDownloadCovers: false,
  shouldDownloadSubtitles: false,
  shouldDownloadSlideshowImages: false,
  shouldDownloadAvatars: false
};

const url = `https://api.apify.com/v2/acts/clockworks~tiktok-scraper/run-sync-get-dataset-items?token=${TOKEN}&memory=4096&timeout=300`;

console.log(`[TikTok] Buscando hasta ${maxItems} virales · queries: ${keywords.join(', ')}`);
const start = Date.now();

const res = await fetch(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(input)
});

if (!res.ok) {
  const text = await res.text();
  console.error(`[TikTok] ERROR ${res.status}: ${text.slice(0, 500)}`);
  process.exit(1);
}

const items = await res.json();
const elapsed = ((Date.now() - start) / 1000).toFixed(1);
console.log(`[TikTok] OK — ${items.length} videos en ${elapsed}s`);

const normalized = items
  .filter(it => it && !it.noResults && (it.id || it.text))
  .map(it => ({
    id: it.id,
    text: it.text || '',
    textLanguage: it.textLanguage || '',
    url: it.webVideoUrl || (it.authorMeta?.name && it.id ? `https://www.tiktok.com/@${it.authorMeta.name}/video/${it.id}` : ''),
    playCount: it.playCount || 0,
    diggCount: it.diggCount || 0,
    shareCount: it.shareCount || 0,
    commentCount: it.commentCount || 0,
    collectCount: it.collectCount || 0,
    createTime: it.createTimeISO || '',
    duration: it.videoMeta?.duration || 0,
    authorName: it.authorMeta?.name || '',
    authorNickname: it.authorMeta?.nickName || '',
    authorFans: it.authorMeta?.fans || 0,
    videoCoverUrl: it.videoMeta?.coverUrl || '',
    musicName: it.musicMeta?.musicName || '',
    hashtags: (it.hashtags || []).map(h => h.name || h).filter(Boolean),
    isAd: Boolean(it.isAd),
    isSponsored: Boolean(it.isSponsored)
  }));

await mkdir(outputDir, { recursive: true });
const outPath = `${outputDir}/raw-tiktok.json`;
await writeFile(outPath, JSON.stringify(normalized, null, 2));
console.log(`[TikTok] Guardado: ${outPath} (${normalized.length} validos)`);
