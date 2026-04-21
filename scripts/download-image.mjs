#!/usr/bin/env node
// Descarga una imagen desde URL y devuelve dataURL base64.
// Importable como modulo (urlToBase64) o ejecutable CLI.
import { readFile, writeFile } from 'node:fs/promises';

export async function urlToBase64(url, { timeout = 15000 } = {}) {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        'Accept': 'image/webp,image/png,image/jpeg,image/*,*/*;q=0.8',
        'Referer': 'https://www.pinterest.com/'
      }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0) throw new Error('Empty body');
    const mime = (res.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
    return `data:${mime};base64,${buf.toString('base64')}`;
  } finally {
    clearTimeout(t);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [inputPath, outputPath] = process.argv.slice(2);
  if (!inputPath || !outputPath) {
    console.error('Uso: download-image.mjs <pinterest.json> <output.json>');
    process.exit(1);
  }
  const pins = JSON.parse(await readFile(inputPath, 'utf8'));
  console.log(`[Download] ${pins.length} imagenes...`);
  const withBase64 = [];
  for (const [i, pin] of pins.entries()) {
    const candidates = [pin.imageUrl, pin.thumbnailUrl].filter(Boolean);
    let ok = false;
    for (const u of candidates) {
      try {
        const dataURL = await urlToBase64(u);
        withBase64.push({ ...pin, dataURL });
        ok = true;
        break;
      } catch (e) {
        // siguiente candidato
      }
    }
    process.stdout.write(`\r[Download] ${i + 1}/${pins.length} ${ok ? 'ok' : 'skip'}   `);
  }
  console.log('');
  await writeFile(outputPath, JSON.stringify(withBase64, null, 2));
  console.log(`[Download] Guardado: ${outputPath} (${withBase64.length}/${pins.length} descargadas)`);
}
