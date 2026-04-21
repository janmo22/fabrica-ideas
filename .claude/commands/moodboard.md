---
description: Genera moodboard + storyboard + guion viral para una campana
argument-hint: "idea de campana" [--mood nombre]
---

Invoca el pipeline completo de Fabrica de Ideas.

**Input del usuario:** `$ARGUMENTS`

Parsea:
- Si tiene `--mood <nombre>`, extrae el mood.
- El resto es la idea de campana.

Si `$ARGUMENTS` esta vacio, pregunta: "¿Idea de campana? (opcionalmente `--mood <nombre>`)"

Llama al subagent `fabrica-ideas` con:
- `campaignIdea`: la idea de campana
- `mood`: el mood o null

Espera a que termine (puede tardar 1-3 min por los scrapings + downloads).

Cuando `fabrica-ideas` devuelva exito, invoca al subagent `orquesta` con el directorio output generado para validar todo.

Finalmente muestra al usuario:
1. El reporte del orquesta
2. Instrucciones claras para abrir los archivos: "Drag & drop de `moodboard.excalidraw` en https://excalidraw.com"
