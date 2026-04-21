# Fabrica de Ideas

Agente de Claude Code que, dada una idea de campana, genera:

- **analisis.excalidraw** — UN solo archivo visual con 4 secciones:
  1. Analisis de virales (top hooks + patron dominante: estructura, tono, formato, hashtags)
  2. Por que buscan esto (conclusion estrategica: promesa, deseo/miedo, busqueda real)
  3. Paleta detectada + insight visual
  4. Moodboard: grid 4x3 con 12 referencias Pinterest embebidas
- **guion.md** — guion del video estructurado por escenas (extra en texto)
- **referencias.md** — top virales TikTok analizados con links (extra en texto)

Usa **Apify** (TikTok + Pinterest), **Claude Code** (subagents) y **Excalidraw** (archivos con imagenes embebidas).

---

## Requisitos

- Node.js &gt;= 20 (necesario para `--env-file`)
- Claude Code instalado
- Cuenta de Apify con un token ([consigue uno aqui](https://console.apify.com/account/integrations))

## Setup

```bash
git clone https://github.com/TU_USER/fabrica-ideas
cd fabrica-ideas

# Credenciales
cp .env.example .env
# Edita .env y pon tu APIFY_TOKEN

# Moods (opcional, puedes empezar sin esto)
cp config.example.json config.json
# Edita config.json y pon las URLs de tus tableros Pinterest
```

## Uso

Dentro del directorio, abre Claude Code y ejecuta:

```
/moodboard "agentes IA para creadores de contenido"
```

Con mood (usa tu tablero Pinterest personal):

```
/moodboard "agentes IA para creadores" --mood minimal
```

El agente:
1. Pide credenciales si faltan
2. Saca 30 virales de TikTok relacionados
3. Saca 12 pins de Pinterest (60% de tu mood + 40% exploracion libre)
4. Analiza y genera moodboard + storyboard + guion + referencias
5. Invoca al orquesta para validar que todo este OK

Tarda **~1-2 minutos** y cuesta **~$0.10** en creditos Apify.

## Modos Pinterest

- **Modo A (con mood):** `--mood minimal` → 60% de pins del tablero `minimal` de tu `config.json`, 40% de busqueda libre.
- **Modo B (sin mood):** sin flag → 100% busqueda libre por keyword.
- **Modo C (hibrido):** es el default cuando pasas `--mood`. Mezcla tu curaduria con exploracion.

Configura tus moods en `config.json`:

```json
{
  "moods": {
    "minimal": "https://pinterest.com/tu_user/minimal-design/",
    "brutalist": "https://pinterest.com/tu_user/brutalism/",
    "y2k": "https://pinterest.com/tu_user/y2k/"
  }
}
```

## Abrir los outputs

Los `.excalidraw` son archivos JSON con imagenes embebidas en base64. Dos opciones:

1. **Web:** ve a [excalidraw.com](https://excalidraw.com), drag &amp; drop el archivo.
2. **App local:** si tienes la app de Excalidraw instalada, doble click.

## Estructura del proyecto

```
fabrica-ideas/
├── .claude/
│   ├── agents/
│   │   ├── fabrica-ideas.md    ← agente principal (orquesta el pipeline)
│   │   └── orquesta.md          ← agente supervisor (valida outputs)
│   └── commands/
│       └── moodboard.md         ← slash command /moodboard
├── scripts/
│   ├── apify-tiktok.mjs         ← clockworks/tiktok-scraper
│   ├── apify-pinterest.mjs      ← automation-lab/pinterest-scraper
│   ├── download-image.mjs       ← URL → dataURL base64
│   └── generate-excalidraw.mjs  ← genera .excalidraw + .md
├── output/                       ← outputs generados (gitignored)
├── config.example.json           ← plantilla de moods
├── .env.example                  ← plantilla de credenciales
└── package.json
```

## Uso directo de scripts (sin agente)

Si quieres probar los scripts sin Claude Code:

```bash
node --env-file=.env scripts/apify-tiktok.mjs "agentes IA,creadores" 30 output/test/
node --env-file=.env scripts/apify-pinterest.mjs "AI dashboard minimal" "" output/test/ 12
# Necesitas construir un plan.json manualmente
node scripts/generate-excalidraw.mjs output/test/plan.json output/test/
```

## Costes Apify (referencia)

- TikTok (clockworks): $1.70 por 1000 videos → ~$0.05 por run (30 videos)
- Pinterest (automation-lab): ~$3.45 por 1000 pins → ~$0.04 por run (12 pins)

Total: **~$0.10 por moodboard completo**.

## Troubleshooting

**"APIFY_TOKEN no encontrado"**
El agente se ejecuta sin leer `.env`. Asegurate de que existe y tiene `APIFY_TOKEN=apify_api_...`.

**"noResults" en TikTok**
Tu query es muy especifica o esta en un idioma sin resultados. Prueba keywords mas cortas (&lt;3 palabras) y en espanol.

**Imagenes no aparecen en Excalidraw**
Al abrir el archivo, Excalidraw necesita unos segundos para parsear los dataURL. Espera. Si sigue sin cargar, verifica con el orquesta:
```
node scripts/validate.mjs output/<slug>/
```

## Licencia

MIT. Hecho para la clase de Jan Moliner — Hazlo con Flow.
