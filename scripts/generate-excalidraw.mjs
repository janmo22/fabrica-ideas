#!/usr/bin/env node
// Genera UN solo archivo: analisis.excalidraw (+ guion.md + referencias.md como extras en texto).
// Layout vertical con 4 secciones: analisis virales, conclusion estrategica, paleta, moodboard.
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
  const s = String(text || '');
  const lines = s.split('\n');
  const longest = lines.reduce((m, l) => Math.max(m, l.length), 0);
  const finalWidth = width || Math.max(longest * fontSize * 0.55, 50);
  const height = lines.length * fontSize * 1.25;
  return baseElement({
    type: 'text',
    x, y,
    width: finalWidth,
    height,
    strokeColor: color,
    text: s,
    fontSize,
    fontFamily,
    textAlign: align,
    verticalAlign: 'top',
    baseline: Math.round(fontSize * 0.9),
    containerId: null,
    originalText: s,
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

function lineEl(x1, y1, x2, y2, { stroke = '#1e1e1e', strokeWidth = 2 } = {}) {
  return baseElement({
    type: 'line',
    x: x1, y: y1,
    width: x2 - x1, height: y2 - y1,
    points: [[0, 0], [x2 - x1, y2 - y1]],
    strokeColor: stroke,
    strokeWidth,
    lastCommittedPoint: null,
    startBinding: null,
    endBinding: null,
    startArrowhead: null,
    endArrowhead: null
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
    appState: { gridSize: null, viewBackgroundColor: bg },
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
        try { dataURL = await urlToBase64(u); break; } catch (e) { lastErr = e; }
      }
      if (dataURL) break;
    }
    if (!dataURL) throw lastErr || new Error('no image url');
  }
  const fileId = randomId();
  const mimeMatch = dataURL.match(/^data:([^;]+)/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  files[fileId] = { mimeType, id: fileId, dataURL, created: Date.now() };
  return fileId;
}

function formatNum(n) {
  if (!n) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function wrap(text, maxChars) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > maxChars) {
      if (cur) lines.push(cur);
      cur = w;
    } else {
      cur = (cur + ' ' + w).trim();
    }
  }
  if (cur) lines.push(cur);
  return lines.join('\n');
}

// ---- generador principal (un solo archivo) ----

export async function generateAnalisis({ plan, outputPath }) {
  const elements = [];
  const files = {};

  const canvasWidth = 1440;
  let y = 40;

  // ============ HEADER ============
  elements.push(textEl(plan.campaign || 'Campana', 40, y, { fontSize: 52, color: '#111' }));
  y += 78;
  elements.push(textEl('Analisis estrategico + Moodboard · Fabrica de Ideas', 40, y, { fontSize: 16, color: '#666' }));
  y += 28;
  const tiktokN = (plan.tiktokAll || []).length;
  const pinsN = (plan.pins || []).length;
  elements.push(textEl(`${tiktokN} virales TikTok analizados · ${pinsN} referencias Pinterest`, 40, y, { fontSize: 13, color: '#888' }));
  y += 40;
  elements.push(lineEl(40, y, canvasWidth - 40, y, { stroke: '#1e1e1e', strokeWidth: 1 }));
  y += 40;

  // ============ SECCION 1: ANALISIS DE VIRALES ============
  elements.push(textEl('01 — ANALISIS DE VIRALES', 40, y, { fontSize: 30, color: '#c66' }));
  y += 55;

  const analysis = plan.virals_analysis || {};
  const colLeft = 40;
  const colRight = 760;
  const colWidth = 640;

  // Col izq: Top hooks con thumbnail
  elements.push(textEl('TOP 5 HOOKS', colLeft, y, { fontSize: 12, color: '#888' }));
  const topHooks = (plan.tiktokAll || []).slice(0, 5);
  const thumbW = 100;
  const thumbH = 178; // ratio TikTok 9:16
  const thumbGap = 18;
  const textX = colLeft + thumbW + 16;
  const textWidth = colWidth - thumbW - 16;
  let hookY = y + 22;

  for (let i = 0; i < topHooks.length; i++) {
    const h = topHooks[i];
    const views = formatNum(h.views);
    const likes = formatNum(h.likes);

    // Thumbnail
    const coverUrl = h.videoCoverUrl;
    if (coverUrl) {
      try {
        const fileId = await addImageToFiles(files, { imageUrl: coverUrl });
        elements.push(imageEl(colLeft, hookY, thumbW, thumbH, fileId));
      } catch (e) {
        console.error(`[Thumb ${i}] fail: ${e.message}`);
        elements.push(rectEl(colLeft, hookY, thumbW, thumbH, { bg: '#eee' }));
        elements.push(textEl('sin thumb', colLeft + 18, hookY + thumbH / 2 - 6, { fontSize: 10, color: '#999' }));
      }
    } else {
      elements.push(rectEl(colLeft, hookY, thumbW, thumbH, { bg: '#eee' }));
    }

    // Número + views (link al TikTok)
    elements.push(textEl(`${i + 1}. ${views} views`, textX, hookY, {
      fontSize: 14, color: '#0066cc', link: h.url
    }));
    // Likes pequeño al lado
    elements.push(textEl(`· ${likes} likes`, textX + 110, hookY + 2, {
      fontSize: 11, color: '#888'
    }));

    // Hook text
    const hookText = wrap(h.hook || h.text || '', 42);
    elements.push(textEl(`"${hookText}"`, textX, hookY + 24, {
      fontSize: 14, color: '#111', width: textWidth
    }));

    // Autor
    if (h.author || h.authorName) {
      const lines = hookText.split('\n').length;
      elements.push(textEl(`@${h.author || h.authorName}`, textX, hookY + 24 + lines * 18 + 8, {
        fontSize: 11, color: '#888'
      }));
    }

    hookY += thumbH + thumbGap;
  }
  const leftEndY = hookY;

  // Col der: Patron dominante
  elements.push(textEl('PATRON DOMINANTE', colRight, y, { fontSize: 12, color: '#888' }));
  let panY = y + 22;

  const addKV = (label, val) => {
    elements.push(textEl(label.toUpperCase(), colRight, panY, { fontSize: 11, color: '#888' }));
    panY += 16;
    const wrapped = wrap(val || '-', 60);
    elements.push(textEl(wrapped, colRight, panY, { fontSize: 14, color: '#222', width: colWidth }));
    panY += wrapped.split('\n').length * 18 + 14;
  };

  addKV('Estructura', analysis.estructura || 'Hook → Desarrollo → CTA');
  addKV('Tono', analysis.tono || 'Directo, aspiracional');
  addKV('Duracion promedio', analysis.duracion || '30-45s');
  addKV('Formato mas frecuente', analysis.formato || 'Tutorial rapido + demo');
  addKV('Hashtags top', Array.isArray(analysis.hashtags) ? analysis.hashtags.slice(0, 6).join(' · ') : (analysis.hashtags || '-'));
  const rightEndY = panY;

  y = Math.max(leftEndY, rightEndY) + 30;
  elements.push(lineEl(40, y, canvasWidth - 40, y, { stroke: '#ccc', strokeWidth: 1 }));
  y += 40;

  // ============ SECCION 2: POR QUE BUSCAN ESTO ============
  elements.push(textEl('02 — POR QUE BUSCAN ESTO', 40, y, { fontSize: 30, color: '#c66' }));
  y += 12;
  elements.push(textEl('Conclusion estrategica: que hace que este contenido funcione', 40, y + 36, { fontSize: 14, color: '#666' }));
  y += 72;

  const insights = plan.why_conclusion || {};
  const cards = [
    { label: 'QUE PROMETE EL VIRAL TOP', text: insights.promesa || 'Resultados visibles con poco esfuerzo' },
    { label: 'DESEO O MIEDO QUE ACTIVA', text: insights.deseo || 'Miedo a quedarse atras + deseo de escala' },
    { label: 'FORMATO QUE SE REPITE', text: insights.formato_repetido || 'Demo de 15s con hook directo' }
  ];

  const cardWidth = 440;
  const cardHeight = 220;
  const cardGap = 20;
  cards.forEach((c, i) => {
    const x = 40 + i * (cardWidth + cardGap);
    elements.push(rectEl(x, y, cardWidth, cardHeight, { bg: '#ffffff', stroke: '#1e1e1e', strokeWidth: 2 }));
    elements.push(textEl(c.label, x + 20, y + 20, { fontSize: 11, color: '#c66' }));
    const wrapped = wrap(c.text, 42);
    elements.push(textEl(wrapped, x + 20, y + 48, { fontSize: 16, color: '#111', width: cardWidth - 40 }));
  });
  y += cardHeight + 28;

  // Box "lo que buscan REALMENTE"
  const realBox = insights.busqueda_real || 'Buscan ahorrar tiempo, no aparecer en camara, y tener ideas infinitas sin depender de la musa.';
  const realBoxLines = wrap(realBox, 100);
  const realBoxHeight = 30 + realBoxLines.split('\n').length * 24 + 40;
  elements.push(rectEl(40, y, canvasWidth - 80, realBoxHeight, { bg: '#f0eadd', stroke: '#c66', strokeWidth: 2 }));
  elements.push(textEl('LO QUE LA GENTE REALMENTE BUSCA', 60, y + 20, { fontSize: 12, color: '#c66' }));
  elements.push(textEl(realBoxLines, 60, y + 46, { fontSize: 18, color: '#111', width: canvasWidth - 120 }));
  y += realBoxHeight + 30;

  elements.push(lineEl(40, y, canvasWidth - 40, y, { stroke: '#ccc', strokeWidth: 1 }));
  y += 40;

  // ============ SECCION 3: PALETA ============
  elements.push(textEl('03 — PALETA DETECTADA', 40, y, { fontSize: 30, color: '#c66' }));
  y += 55;

  const palette = (plan.palette || []).slice(0, 5);
  const swatchSize = 100;
  const swatchGap = 16;
  palette.forEach((color, i) => {
    const x = 40 + i * (swatchSize + swatchGap);
    elements.push(rectEl(x, y, swatchSize, swatchSize, { bg: color, stroke: '#1e1e1e', strokeWidth: 1 }));
    elements.push(textEl(color, x, y + swatchSize + 6, { fontSize: 11, color: '#555' }));
  });
  // Insight al lado
  const paletteInsight = plan.palette_insight || 'Dark mode dominante. Dashboards minimal con contraste alto.';
  const paletteX = 40 + palette.length * (swatchSize + swatchGap) + 20;
  elements.push(textEl('INSIGHT VISUAL', paletteX, y, { fontSize: 11, color: '#888' }));
  elements.push(textEl(wrap(paletteInsight, 40), paletteX, y + 20, { fontSize: 14, color: '#333', width: canvasWidth - paletteX - 40 }));

  y += swatchSize + 60;
  elements.push(lineEl(40, y, canvasWidth - 40, y, { stroke: '#ccc', strokeWidth: 1 }));
  y += 40;

  // ============ SECCION 4: MOODBOARD ============
  elements.push(textEl('04 — MOODBOARD (12 REFERENCIAS)', 40, y, { fontSize: 30, color: '#c66' }));
  y += 12;
  elements.push(textEl('60% de tu tablero personal · 40% exploracion Pinterest', 40, y + 36, { fontSize: 14, color: '#666' }));
  y += 72;

  const imgSize = 320;
  const gap = 20;
  const cols = 4;
  const sliced = (plan.pins || []).slice(0, 12);

  for (let i = 0; i < sliced.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = 40 + col * (imgSize + gap);
    const imgY = y + row * (imgSize + gap);
    const pin = sliced[i];
    try {
      const fileId = await addImageToFiles(files, pin);
      elements.push(imageEl(x, imgY, imgSize, imgSize, fileId));
      if (pin.source) {
        const label = pin.source === 'mood' ? 'TU MOOD' : 'EXPLORACION';
        const labelColor = pin.source === 'mood' ? '#2a7' : '#77a';
        elements.push(rectEl(x + 8, imgY + 8, 100, 22, { bg: '#ffffff', stroke: labelColor, strokeWidth: 1 }));
        elements.push(textEl(label, x + 16, imgY + 13, { fontSize: 10, color: labelColor }));
      }
    } catch (e) {
      console.error(`[Moodboard] Skip pin ${i}: ${e.message}`);
      elements.push(rectEl(x, imgY, imgSize, imgSize, { bg: '#eee' }));
    }
  }
  y += Math.ceil(sliced.length / cols) * (imgSize + gap);

  // Pie
  y += 20;
  elements.push(textEl('— Fin del analisis — generado por Fabrica de Ideas', 40, y, { fontSize: 12, color: '#aaa' }));

  const doc = buildExcalidraw({ elements, files });
  await writeFile(outputPath, JSON.stringify(doc, null, 2));
  console.log(`[Analisis] ${outputPath} (${Object.keys(files).length} imgs, ${elements.length} elementos)`);
}

// ---- guion.md (guion de video + escenas + referencias por escena) ----

export function generateGuionMd(plan) {
  const total = (plan.scenes || []).reduce((s, sc) => s + (sc.duration || 0), 0);
  let md = `# Guion: ${plan.campaign}\n\n`;
  md += `**Duracion total:** ${total}s · **Escenas:** ${(plan.scenes || []).length}\n\n`;
  md += `## Angulos de campana\n\n`;
  (plan.angles || []).forEach((a, i) => { md += `${i + 1}. ${a}\n`; });
  md += `\n## Paleta\n\n` + (plan.palette || []).map(c => `\`${c}\``).join(' · ') + `\n\n`;
  md += `---\n\n`;
  (plan.scenes || []).forEach((scene, i) => {
    md += `## Escena ${i + 1} — ${scene.title} (${scene.duration}s)\n\n`;
    md += `**Copy:**\n\n> ${scene.copy}\n\n`;
    if (scene.action) md += `**Accion visual:** ${scene.action}\n\n`;
    if (scene.tiktokRef?.url) {
      md += `**Inspirado en:** [ver TikTok](${scene.tiktokRef.url})\n`;
      if (scene.tiktokRef.hook) md += `**Hook original:** "${scene.tiktokRef.hook}"\n`;
      md += `**Metricas:** ${formatNum(scene.tiktokRef.views)} views · ${formatNum(scene.tiktokRef.likes)} likes\n\n`;
    }
    if (scene.referencePin?.imageUrl) {
      md += `**Referencia visual:** [ver pin](${scene.referencePin.url || scene.referencePin.imageUrl})\n\n`;
    }
    md += `---\n\n`;
  });
  return md;
}

// ---- referencias.md (todos los virales analizados) ----

export function generateReferenciasMd(plan) {
  let md = `# Referencias — ${plan.campaign}\n\n`;
  md += `## Top virales TikTok (${(plan.tiktokAll || []).length})\n\n`;
  md += `| Views | Likes | Hook | URL |\n|---|---|---|---|\n`;
  (plan.tiktokAll || []).forEach(v => {
    const hook = String(v.hook || v.text || '').replace(/\|/g, '/').replace(/\n/g, ' ').slice(0, 70);
    md += `| ${formatNum(v.views)} | ${formatNum(v.likes)} | ${hook}... | [ver](${v.url}) |\n`;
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

  await generateAnalisis({ plan, outputPath: `${outputDir}/analisis.excalidraw` });

  await writeFile(`${outputDir}/guion.md`, generateGuionMd(plan));
  console.log(`[Guion] ${outputDir}/guion.md`);

  await writeFile(`${outputDir}/referencias.md`, generateReferenciasMd(plan));
  console.log(`[Referencias] ${outputDir}/referencias.md`);

  console.log(`\n[OK] Abre ${outputDir}/analisis.excalidraw en https://excalidraw.com (drag & drop).`);
}
