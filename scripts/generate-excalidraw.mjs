#!/usr/bin/env node
// Genera moodboard.excalidraw + storyboard.excalidraw + guion.md + referencias.md
// Input: plan.json (con campaign, angles, palette, scenes, pins, tiktokAll)
// Uso: node scripts/generate-excalidraw.mjs <plan.json> <outputDir>
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { urlToBase64 } from './download-image.mjs';

// ---- helpers Excalidraw ----

function randomId() { return randomUUID().replace(/-/g, '').slice(0, 20); }
function randomSeed() { return Math.floor(Math.random() * 2 ** 31); }

function baseElement(overrides) {
  return {
    id: randomId(),
    angle: 0,
    strokeColor: '#1e1e1e',
    backgroundColor: 'transparent',
    fillStyle: 'solid',
    strokeWidth: 1,
    strokeStyle: 'solid',
    roughness: 0,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: null,
    seed: randomSeed(),
    version: 1,
    versionNonce: randomSeed(),
    isDeleted: false,
    boundElements: [],
    updated: Date.now(),
    link: null,
    locked: false,
    ...overrides
  };
}

function textEl(text, x, y, { fontSize = 20, width, color = '#1e1e1e', align = 'left', link = null, fontFamily = 3 } = {}) {
  const lines = String(text).split('\n');
  const longest = lines.reduce((m, l) => Math.max(m, l.length), 0);
  const finalWidth = width || Math.max(longest * fontSize * 0.55, 50);
  const height = lines.length * fontSize * 1.25;
  return baseElement({
    type: 'text',
    x, y,
    width: finalWidth,
    height,
    strokeColor: color,
    text: String(text),
    fontSize,
    fontFamily,
    textAlign: align,
    verticalAlign: 'top',
    baseline: Math.round(fontSize * 0.9),
    containerId: null,
    originalText: String(text),
    lineHeight: 1.25,
    link
  });
}

function rectEl(x, y, width, height, { bg = 'transparent', stroke = '#1e1e1e', strokeWidth = 2, rounded = true } = {}) {
  return baseElement({
    type: 'rectangle',
    x, y, width, height,
    backgroundColor: bg,
    strokeColor: stroke,
    strokeWidth,
    fillStyle: 'solid',
    roundness: rounded ? { type: 3 } : null
  });
}

function imageEl(x, y, width, height, fileId) {
  return baseElement({
    type: 'image',
    x, y, width, height,
    status: 'saved',
    fileId,
    scale: [1, 1],
    strokeColor: 'transparent'
  });
}

function buildExcalidraw({ elements, files, bg = '#f8f7f4' }) {
  return {
    type: 'excalidraw',
    version: 2,
    source: 'fabrica-ideas',
    elements,
    appState: {
      gridSize: null,
      viewBackgroundColor: bg
    },
    files: files || {}
  };
}

async function addImageToFiles(files, pin, { retries = 2 } = {}) {
  let dataURL = pin.dataURL;
  if (!dataURL) {
    const candidates = [pin.imageUrl, pin.thumbnailUrl].filter(Boolean);
    let lastErr;
    for (const u of candidates) {
      for (let i = 0; i <= retries; i++) {
        try {
          dataURL = await urlToBase64(u);
          break;
        } catch (e) { lastErr = e; }
      }
      if (dataURL) break;
    }
    if (!dataURL) throw lastErr || new Error('no image url');
  }
  const fileId = randomId();
  const mimeMatch = dataURL.match(/^data:([^;]+)/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  files[fileId] = {
    mimeType,
    id: fileId,
    dataURL,
    created: Date.now()
  };
  return fileId;
}

// ---- moodboard ----

export async function generateMoodboard({ campaign, angles, palette, pins, outputPath }) {
  const elements = [];
  const files = {};

  // Titulo
  elements.push(textEl(campaign, 40, 40, { fontSize: 52, color: '#1e1e1e', fontFamily: 3 }));
  elements.push(textEl('MOODBOARD · Fabrica de Ideas', 40, 115, { fontSize: 16, color: '#888' }));

  // Paleta (5 swatches arriba)
  const paletteY = 160;
  (palette || []).slice(0, 5).forEach((color, i) => {
    elements.push(rectEl(40 + i * 70, paletteY, 60, 60, { bg: color, stroke: '#1e1e1e', strokeWidth: 1 }));
    elements.push(textEl(color, 40 + i * 70, paletteY + 68, { fontSize: 11, color: '#555' }));
  });

  // Angulos
  const anglesY = 260;
  elements.push(textEl('ANGULOS DE CAMPANA', 40, anglesY, { fontSize: 14, color: '#c66' }));
  (angles || []).slice(0, 3).forEach((a, i) => {
    elements.push(textEl(`${i + 1}. ${a}`, 40, anglesY + 30 + i * 30, { fontSize: 18, color: '#333', width: 1300 }));
  });

  // Grid 4x3 de imagenes
  const gridStartY = 440;
  const imgSize = 320;
  const gap = 24;
  const cols = 4;

  const sliced = (pins || []).slice(0, 12);
  for (let i = 0; i < sliced.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = 40 + col * (imgSize + gap);
    const y = gridStartY + row * (imgSize + gap);
    const pin = sliced[i];

    try {
      const fileId = await addImageToFiles(files, pin);
      elements.push(imageEl(x, y, imgSize, imgSize, fileId));
      // etiqueta source (mood / explore)
      if (pin.source) {
        const label = pin.source === 'mood' ? 'TU MOOD' : 'EXPLORACION';
        const labelColor = pin.source === 'mood' ? '#2a7' : '#77a';
        elements.push(rectEl(x + 8, y + 8, 90, 22, { bg: '#ffffff', stroke: labelColor, strokeWidth: 1, rounded: true }));
        elements.push(textEl(label, x + 14, y + 13, { fontSize: 10, color: labelColor }));
      }
    } catch (e) {
      console.error(`[Moodboard] Skip pin ${i}: ${e.message}`);
      elements.push(rectEl(x, y, imgSize, imgSize, { bg: '#eee', stroke: '#ccc' }));
      elements.push(textEl('(no image)', x + imgSize / 2 - 30, y + imgSize / 2, { fontSize: 14, color: '#999' }));
    }
  }

  const doc = buildExcalidraw({ elements, files });
  await writeFile(outputPath, JSON.stringify(doc, null, 2));
  console.log(`[Moodboard] ${outputPath} (${Object.keys(files).length} imgs, ${elements.length} elementos)`);
}

// ---- storyboard ----

export async function generateStoryboard({ campaign, scenes, outputPath }) {
  const elements = [];
  const files = {};

  const totalDuration = scenes.reduce((s, sc) => s + (sc.duration || 0), 0);
  elements.push(textEl(`${campaign} — STORYBOARD`, 40, 40, { fontSize: 44 }));
  elements.push(textEl(`${scenes.length} escenas · ${totalDuration}s totales`, 40, 105, { fontSize: 16, color: '#888' }));

  const startY = 160;
  const cardWidth = 360;
  const cardHeight = 640;
  const gap = 28;
  const imgHeight = 220;

  for (let i = 0; i < scenes.length; i++) {
    const scene = scenes[i];
    const x = 40 + i * (cardWidth + gap);
    const y = startY;

    // Card
    elements.push(rectEl(x, y, cardWidth, cardHeight, { bg: '#ffffff', stroke: '#1e1e1e', strokeWidth: 2 }));

    // Header escena
    elements.push(textEl(`ESCENA ${i + 1}`, x + 24, y + 24, { fontSize: 12, color: '#888' }));
    elements.push(textEl(String(scene.title || '').toUpperCase(), x + 24, y + 48, { fontSize: 22, width: cardWidth - 48 }));
    elements.push(textEl(`${scene.duration || 0}s`, x + 24, y + 90, { fontSize: 14, color: '#c66' }));

    // Imagen referencia
    const imgY = y + 120;
    const imgX = x + 24;
    const imgW = cardWidth - 48;
    if (scene.referencePin) {
      try {
        const fileId = await addImageToFiles(files, scene.referencePin);
        elements.push(imageEl(imgX, imgY, imgW, imgHeight, fileId));
      } catch (e) {
        elements.push(rectEl(imgX, imgY, imgW, imgHeight, { bg: '#eee' }));
      }
    } else {
      elements.push(rectEl(imgX, imgY, imgW, imgHeight, { bg: '#eee' }));
    }

    // Copy
    const copyY = imgY + imgHeight + 20;
    elements.push(textEl('COPY / VOZ', x + 24, copyY, { fontSize: 11, color: '#888' }));
    elements.push(textEl(scene.copy || '', x + 24, copyY + 18, {
      fontSize: 15,
      width: cardWidth - 48,
      color: '#111'
    }));

    // Accion
    if (scene.action) {
      const actionY = copyY + 100;
      elements.push(textEl('ACCION VISUAL', x + 24, actionY, { fontSize: 11, color: '#888' }));
      elements.push(textEl(scene.action, x + 24, actionY + 18, {
        fontSize: 13,
        width: cardWidth - 48,
        color: '#444'
      }));
    }

    // Link TikTok referencia
    if (scene.tiktokRef && scene.tiktokRef.url) {
      const refY = y + cardHeight - 90;
      elements.push(textEl('REFERENCIA VIRAL', x + 24, refY, { fontSize: 11, color: '#888' }));
      elements.push(textEl('Ver TikTok original →', x + 24, refY + 18, {
        fontSize: 12,
        color: '#0066cc',
        link: scene.tiktokRef.url
      }));
      const hookShort = (scene.tiktokRef.hook || '').slice(0, 50);
      elements.push(textEl(`"${hookShort}${(scene.tiktokRef.hook || '').length > 50 ? '...' : ''}"`, x + 24, refY + 38, {
        fontSize: 11,
        color: '#666',
        width: cardWidth - 48
      }));
      const views = formatNum(scene.tiktokRef.views);
      const likes = formatNum(scene.tiktokRef.likes);
      elements.push(textEl(`${views} views · ${likes} likes`, x + 24, refY + 58, {
        fontSize: 11,
        color: '#888'
      }));
    }
  }

  const doc = buildExcalidraw({ elements, files });
  await writeFile(outputPath, JSON.stringify(doc, null, 2));
  console.log(`[Storyboard] ${outputPath} (${Object.keys(files).length} imgs, ${elements.length} elementos)`);
}

function formatNum(n) {
  if (!n) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

// ---- guion.md ----

export function generateGuionMd(plan) {
  const total = plan.scenes.reduce((s, sc) => s + (sc.duration || 0), 0);
  let md = `# Guion: ${plan.campaign}\n\n`;
  md += `**Duracion total:** ${total}s\n`;
  md += `**Escenas:** ${plan.scenes.length}\n\n`;
  md += `## Angulos de campana\n\n`;
  (plan.angles || []).forEach((a, i) => { md += `${i + 1}. ${a}\n`; });
  md += `\n## Paleta\n\n`;
  md += (plan.palette || []).map(c => `\`${c}\``).join(' · ') + '\n\n';
  md += `---\n\n`;

  plan.scenes.forEach((scene, i) => {
    md += `## Escena ${i + 1} — ${scene.title} (${scene.duration}s)\n\n`;
    md += `**Copy:**\n\n> ${scene.copy}\n\n`;
    if (scene.action) md += `**Accion visual:** ${scene.action}\n\n`;
    if (scene.tiktokRef && scene.tiktokRef.url) {
      md += `**Inspirado en:** [ver TikTok](${scene.tiktokRef.url})\n`;
      if (scene.tiktokRef.hook) md += `**Hook original:** "${scene.tiktokRef.hook}"\n`;
      md += `**Metricas:** ${formatNum(scene.tiktokRef.views)} views · ${formatNum(scene.tiktokRef.likes)} likes\n\n`;
    }
    if (scene.referencePin && scene.referencePin.imageUrl) {
      md += `**Referencia visual (Pinterest):** [ver pin](${scene.referencePin.url || scene.referencePin.imageUrl})\n\n`;
    }
    md += `---\n\n`;
  });
  return md;
}

// ---- referencias.md ----

export function generateReferenciasMd(plan) {
  let md = `# Referencias — ${plan.campaign}\n\n`;
  md += `## Top virales TikTok (${(plan.tiktokAll || []).length})\n\n`;
  md += `| Views | Likes | Hook | URL |\n|---|---|---|---|\n`;
  (plan.tiktokAll || []).forEach(v => {
    const hook = String(v.hook || v.text || '').replace(/\|/g, '/').slice(0, 70);
    md += `| ${formatNum(v.views || v.playCount)} | ${formatNum(v.likes || v.diggCount)} | ${hook}... | [ver](${v.url}) |\n`;
  });
  md += `\n## Pinterest (${(plan.pins || []).length} pins)\n\n`;
  (plan.pins || []).forEach((p, i) => {
    const src = p.source === 'mood' ? 'MOOD' : 'EXPLORE';
    const title = p.title || p.altText || 'Sin titulo';
    md += `${i + 1}. **[${src}]** ${title} · [imagen](${p.imageUrl})`;
    if (p.url) md += ` · [pin](${p.url})`;
    md += `\n`;
  });
  return md;
}

// ---- CLI ----

if (import.meta.url === `file://${process.argv[1]}`) {
  const [planPath, outputDir] = process.argv.slice(2);
  if (!planPath || !outputDir) {
    console.error('Uso: generate-excalidraw.mjs <plan.json> <outputDir>');
    process.exit(1);
  }
  const plan = JSON.parse(await readFile(planPath, 'utf8'));
  await mkdir(outputDir, { recursive: true });

  await generateMoodboard({
    campaign: plan.campaign,
    angles: plan.angles,
    palette: plan.palette,
    pins: plan.pins,
    outputPath: `${outputDir}/moodboard.excalidraw`
  });

  await generateStoryboard({
    campaign: plan.campaign,
    scenes: plan.scenes,
    outputPath: `${outputDir}/storyboard.excalidraw`
  });

  await writeFile(`${outputDir}/guion.md`, generateGuionMd(plan));
  console.log(`[Guion] ${outputDir}/guion.md`);

  await writeFile(`${outputDir}/referencias.md`, generateReferenciasMd(plan));
  console.log(`[Referencias] ${outputDir}/referencias.md`);

  console.log(`\n[OK] Listo. Abre los .excalidraw en https://excalidraw.com (drag & drop).`);
}
