# Job Acquisition System — diseño

## Contexto

Andrés (Andy), Software Engineer en Quito, Ecuador (9 años, Node.js/TypeScript/AWS), busca trabajo tech remoto internacional. Quiere una app propia en Next.js + React que trate la búsqueda como una **máquina de adquisición B2B**: cada vacante es un lead en un pipeline, con embudo medible, estrategias configurables y agentes de IA que hacen el trabajo pesado mientras él decide y envía. Hoy usa un agente externo (“dot”) con hojas de Google; la app lo reemplaza por algo propio, fácil de usar, con etapas claras y un dashboard que explique por qué un lead avanza o se detiene.

Filosofía: *descubrir ampliamente, filtrar inteligentemente, postular estratégicamente, medir conversiones y optimizar continuamente.* La app nunca envía nada sola: **el agente prepara, Andy envía**.

- v1: solo Andy, local en su Mac. Después se abre a otros (fuera de este plan).
- Repo `quemasandy/new_job` (README + `.gitignore`). Rama `claude/awesome-edison-tgm3dz`.
- **Éxito v1:** la usa a diario; suben sus entrevistas/semana y su tasa postulación→screening frente a su línea base.

## Decisiones (resumen)

1. **8 etapas fijas** con subestados: Descubierta · Calificada · Preparación · Postulada (Enviada / Acuse genérico / Acuse con cargo) · Screening · Entrevistas (Entrevistas / Prueba técnica / Evaluación final) · Oferta · Contratado (Contrato firmado / Onboarding). Las 14 etapas del documento quedan dentro: generación + validación → Descubierta (marca **Verificada**, contada como paso en el embudo); calificación + scoring → Calificada; investigación + preparación → Preparación; postulación + seguimiento → Postulada; evaluación final → Entrevistas; inteligencia de mercado → Empresas y Mercado.
2. **Cierres sin borrar nunca:** Descartada, Rechazada, Sin respuesta, Pausada, Expirada, Declinada; con feedback (“lo que dijo la empresa” vs “nuestras hipótesis”), marca “no volver a postular” y “reactivar el [fecha]”.
3. **Tareas con responsable (Yo/Agente) y hora**: toda oportunidad activa tiene al menos una tarea abierta.
4. **Estrategias configurables (como campañas):** objetivo (roles por prioridad, industrias, evitar), listas de empresas (incluidas/excluidas/excepción/plan B), **reglas “Si [dato] [condición] → [efecto]”** (Descartar, Por validar, Requiere tu aprobación, Alerta, ±puntos, Prioridad baja, Plan B, Lista sin consultar), criterio libre para el agente, fuentes, horario propio, autonomía, pesos y umbral. Plantillas iniciales desde la Guía de dot: Búsqueda general (mié/sáb 10:00), Nubank (lun/jue 10:00), Socios Anthropic (plan B).
5. **Dato faltante ⇒ “Por validar” con bloqueo** (qué, quién lo resuelve, siguiente paso), nunca descarte. **“Lista para postular”** solo si pasan todas las reglas y no hay bloqueos. “Lista sin consultar” (p. ej. reputación ≥ 4,0) marca, no envía.
6. **Perfil común:** CV maestro, versiones de CV (la interna de Globant marcada **prohibida**), reglas de veracidad (Software Engineer, no Tech Lead; inglés B2; IA en prototipos y en el trabajo de desarrollo), frases prohibidas, banco de casos reales, habilidades, salario **meta USD 3.000/mes y piso USD 2.500/mes**, ubicación Quito.
7. **Dinero en USD/mes** (se guarda el monto original, moneda, periodo y tipo: publicado/estimado/oferta).
8. **Dashboard** (reemplaza a “Embudo”): Recorrido por lead · Embudo (conversiones, cuello de botella, simulador) · Qué funciona (grupos con n ≥ 5, aviso correlación ≠ causa) · Por qué se detienen. Filtros por estrategia y período.
9. **Hoy** (inicio): Necesita tu decisión · Tus tareas · Lo que hizo el agente · Estancados. Navegación: Hoy · Pipeline · Dashboard | Empresas · Contactos · Estrategias | Perfil · Ajustes.
10. **Local en Mac:** SQLite; arranque automático (LaunchAgent), trabajos atrasados se ejecutan al encender, notificaciones nativas (clic abre Hoy), **respaldo diario automático** en carpeta elegida (p. ej. iCloud Drive), conserva 30, restaurar desde Ajustes. Secretos en el **Llavero de macOS**.
11. **IA intercambiable:** v1 **NVIDIA Nemotron 3 Super** vía API de NVIDIA (`nvidia/nemotron-3-super-120b-a12b`, compatible con OpenAI en `https://integrate.api.nvidia.com/v1`); OpenRouter de pago = mismo adaptador. **Claude** entra en la fase B con el SDK oficial `@anthropic-ai/sdk` (modelo `claude-opus-5-5`) y la clave de Andy; **Linked billing** (Claude Platform OAuth, beta) queda para la versión multiusuario en servidor. Flujos dirigidos por código, salidas JSON validadas con zod, modelo asignable por tarea. **Privacidad:** el modelo ve CV, vacantes y solo correos ya filtrados como de empleo.
12. **Buscador web: Tavily** (1.000 créditos/mes gratis; presupuesto con aviso al 80 %). Nunca se abre LinkedIn, Indeed ni Glassdoor (reputación desde resultados de búsqueda o manual). Correos de contactos solo si están publicados.
13. **Google (OAuth propio, solo lectura):** importación repetible de las hojas de dot + **Bandeja Gmail** (acuses se registran solos; lo demás, sugerencias aprobables).
14. **Agentes:** fase B = Buscador, Calificador, Preparador (automático con tope por corrida), Seguimiento, Explorador (sugiere empresas). Fase D = Coach y Analista. Contenido externo = datos no confiables: la IA solo devuelve JSON y el código hace los cambios.
15. **CV adaptado:** un solo formato, **PDF con texto real, una columna, encabezados estándar**, desde el CV maestro; autoverificación ATS; verificador de veracidad.
16. **RAG local:** FTS5 + `sqlite-vec` + embeddings multilingües locales; búsqueda híbrida para agentes y para “Preguntar a tus datos”.
17. **Orden: A Núcleo → C Google, Bandeja e IA → B Agentes → D Conocimiento y Mercado.**

## Arquitectura

```
Navegador ─▶ Next.js (UI + Server Actions, puerto 3210) ─▶ SQLite (Drizzle) ◀─ Worker (Node)
                                                                         ├─ cola + programador (America/Guayaquil)
                                                                         ├─ LlmProvider: Nemotron (NVIDIA) | Claude (@anthropic-ai/sdk)
                                                                         ├─ Herramientas: Tavily, lector web, ATS, Remotive, HN, Gmail, búsqueda local
                                                                         └─ Notificaciones macOS · respaldo diario
```
- Lógica de negocio en funciones puras `src/domain/` (Vitest); repos `src/db/repo/` reciben `db` (SQLite en memoria en pruebas); la UI solo compone.
- Toda tabla con `userId` (`'local'`) para la futura migración a Postgres + pgvector.

## Fases

### Fase A — Núcleo (plan detallado abajo)
Pipeline, Hoy, estrategias y reglas, perfil, empresas, contactos, dashboard y respaldo. Todo usable a mano, **sin IA ni llamadas externas**.

### Fase C — Google, Bandeja e IA (plan detallado al terminar A)
- C1 **Worker y programador:** tabla `jobs` (tipo, payload, estado, intentos, `runAt`), límites de ritmo por proveedor, reintentos, corridas visibles en “Lo que hizo el agente”, catch-up de corridas atrasadas, botón Detener. El respaldo diario pasa al programador.
- C2 **macOS:** `npm run mac:install` instala un LaunchAgent (`next start -p 3210` + worker al iniciar sesión); notificaciones con `node-notifier` (clic abre `http://localhost:3210/`).
- C3 **Llavero:** `security add-generic-password` / `find-generic-password`; Ajustes › Conexiones.
- C4 **Google OAuth** (app de escritorio en el proyecto de Google Cloud de Andy, flujo loopback, scopes `gmail.readonly` + `spreadsheets.readonly`; tokens en Llavero).
- C5 **Importación de dot** (URLs de hojas pegadas en Ajustes; vista previa crea/actualiza/omite; repetible por clave; nunca escribe en Google). Mapeo: Confirmada→Postulada (Acuse con cargo); Entrevista→Entrevistas; Onboarding→Contratado (Onboarding); Reintentar→Preparación + tarea “Reintentar envío”; Seguimientos→tareas (Andy→Yo, dot→Agente); Empresas objetivo y Socios Anthropic→listas de estrategias; Portales→fuentes; Bitácora→bitácora (autor import); Contactos→contactos; Hallazgos y Feedback→notas de conocimiento; Guía→revisión de plantillas.
- C6 **Capa de IA:** `LlmProvider { generateStructured(task, prompt, schema), runTools(task, prompt, tools, {maxSteps}) }`; adaptador NVIDIA con el SDK `openai` (`baseURL` de NVIDIA, temperatura 1.0 y top_p 0.95 según la ficha del modelo); `FakeProvider` para pruebas; reintento si el JSON no valida; registro de tokens y costo estimado; modelo por tarea en Ajustes.
- C7 **Bandeja Gmail:** lectura incremental (`historyId`) solo de remitentes ATS, dominios de empresas del pipeline, contactos y palabras clave; diario 8:30 + al encender + “Revisar ahora”; clasificación (acuse genérico / acuse con cargo / rechazo / invitación / prueba / oferta / otro); acuses se registran solos con evidencia; cambios de etapa y cierres como sugerencias en Hoy (configurable por tipo).
- Verificación: pruebas con respuestas de Gmail/Sheets simuladas y `FakeProvider`; prueba manual con la cuenta de Andy.

### Fase B — Agentes (plan detallado al terminar C)
- B1 **Herramientas:** Tavily (`WebSearchProvider`), lector web (bloquea linkedin.com, indeed.com, glassdoor.com y subdominios; tamaño máx.; HTML→texto), clientes Greenhouse (`boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true`), Lever (`api.lever.co/v0/postings/{site}?mode=json`, UE `api.eu.lever.co`), Ashby (`api.ashbyhq.com/posting-api/job-board/{name}?includeCompensation=true`) con preguntas del formulario, Remotive (caché diaria, atribución, ≤ 2 llamadas/día), HN Who’s Hiring (Algolia).
- B2 **Buscador** (horario de cada estrategia): fuentes → IA extrae `LeadFacts` → clave anti-duplicado, verificación en sitio oficial/ATS, antigüedad → Descubierta.
- B3 **Calificador:** motor de reglas de la fase A + reputación por Tavily (nota, nº de reseñas, URL) + 5 subpuntajes con razones + señales rojas (guardias, legado, rol comercial) + 3 preguntas por finalista. Correcciones de Andy guardadas para calibrar.
- B4 **Explorador:** empresas sugeridas por estrategia con resumen y ATS detectado.
- B5 **Preparador** (automático con tope): anti-duplicado (BD + Gmail) → brief → CV adaptado (PDF con `@react-pdf/renderer`, una columna) + autoverificación ATS (`unpdf`) + diferencias vs maestro → respuestas del formulario → mensaje a contacto publicado → **verificador de veracidad** (IA + frases prohibidas); todo en borrador; Andy aprueba, envía y registra.
- B6 **Seguimiento** diario: borradores según cadencia y Bandeja; propone “Sin respuesta”.
- B7 **Adaptador Claude:** `@anthropic-ai/sdk`, `claude-opus-5-5`, salidas estructuradas con `output_config.format` (sin `tool_choice` forzado), `thinking: {type: "adaptive"}`, `fallbacks: "default"` (beta `server-side-fallback-2026-07-01`) y manejo de `stop_reason: "refusal"`; credencial desde Llavero o `ant auth login`.
- B8 **Prueba de calidad:** `npm run eval:agent -- calificador --provider nvidia|claude` sobre leads históricos importados con decisiones conocidas; reporte de acuerdo por tarea.

### Fase D — Conocimiento y Mercado (plan detallado al terminar B)
- D1 **Índice RAG:** FTS5 + `sqlite-vec` + embeddings locales (`@huggingface/transformers`, modelo multilingüe pequeño) sobre vacantes (también descartadas), empresas, contactos, bitácora, correos, feedback, casos y documentos; búsqueda híbrida (fusión de rangos) como herramienta `searchKnowledge` y pantalla “Preguntar a tus datos” con citas.
- D2 **Mercado:** puestos más demandados y cuánto pagan (mediana/p25/p75 USD/mes con n; publicados y ofertas, estimados aparte) por estrategia y período; empresas que contratan remoto desde Ecuador.
- D3 **Habilidades:** las que tienes vs las que te faltan (frecuencia en vacantes calificadas) y brechas en descartes/rechazos (marcadas como hipótesis).
- D4 **Coach** a pedido (screening, entrevistas con casos STAR, evaluación de oferta vs meta/piso).
- D5 **Analista** semanal (explica el dashboard, propone cambios a reglas; Andy aprueba).

### Fuera de este plan
Multiusuario en servidor (login, Postgres + pgvector, Linked billing con app OAuth, identidad de backend vía WIF y cuenta de servicio operadora), móvil, envío automático.

