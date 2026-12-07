# Fase A — Núcleo: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** App local en Next.js donde Andy gestiona su búsqueda con 8 etapas, tareas con responsable, estrategias con reglas, bloqueos, perfil, empresas, contactos, dashboard y respaldo diario — todo a mano, sin IA.

**Architecture:** Next.js App Router; Server Components leen SQLite vía Drizzle; Server Actions mutan. Dominio puro en `src/domain/`, repos en `src/db/repo/` con `db` por parámetro.

**Tech Stack:** Next.js 16.5 · React 19 · TypeScript strict · Tailwind (de create-next-app) · Drizzle ORM 0.45.4 + drizzle-kit 0.31.11 + better-sqlite3 13.2.0 · Vitest 5.1.2 · @dnd-kit/core 6.3.1 · zod 4.6.7 · date-fns 4.4.0 · unpdf 2.2.3 · lucide-react 1.88.0 · tsx 4.23.15.

**Spec:** `docs/superpowers/specs/2026-12-06-job-acquisition-system-design.md` (se reescribe con las secciones Contexto → Fases de este documento al salir del modo plan).

## Global Constraints

- UI 100 % en español, identificadores en inglés, `<html lang="es">`. Puerto `3210` (`next dev -p 3210`, `next start -p 3210`).
- Etiquetas exactas — etapas: Descubierta, Calificada, Preparación, Postulada, Screening, Entrevistas, Oferta, Contratado. Subestados: Enviada, Acuse genérico, Acuse con cargo, Entrevistas, Prueba técnica, Evaluación final, Contrato firmado, Onboarding. Cierres: Descartada, Rechazada, Sin respuesta, Pausada, Expirada, Declinada. Canales: Portal/ATS, Mensaje directo, Referido, Reclutador. Prioridades: Excepción, Alta, Media, Baja. Tipos: Empleo, Proyecto, Expert network, Pago por hora. Responsables: Yo, Agente.
- **Nunca se borra una oportunidad** (no existe función, acción ni ruta de borrado).
- **Toda oportunidad `active` tiene ≥ 1 tarea abierta** (lo garantizan los repos; una prueba lo verifica).
- Dinero normalizado en **USD/mes** (entero) + original (monto, moneda, periodo, tipo). Fechas en hora local de la Mac.
- Toda tabla con `userId text not null default 'local'`. BD en `data/jas.db` (`JAS_DB_PATH` la sobreescribe); `/data/` en `.gitignore`.
- Sin llamadas a modelos de IA ni APIs externas en esta fase.
- Node 22, `"strict": true`, versiones de Tech Stack fijadas con `npm install <pkg>@<versión>`.
- Cada tarea sigue TDD: escribir pruebas → verlas fallar → implementar → verlas pasar → `npm run typecheck` → commit en `claude/awesome-edison-tgm3dz` con el pie de atribución de la sesión.
- Tareas de UI: cargar la skill `frontend-design` antes de empezar; Dashboard: también la skill `dataviz`.

## Review Focus

1. **URL ya capturada con variaciones** (`www.`, `/` final, `?utm_source=…`, `http`) o misma fuente + ID externo ⇒ “Ya está en tu pipeline” con enlace, sin duplicar. → Tarea 9.
2. **Dato faltante** (salario no publicado, Ecuador no verificado, fecha desconocida) ⇒ “Por validar” con bloqueo “Falta dato: …”; nunca Descartada ni “Lista para postular”. → Tareas 3 y 9.
3. **Editar reglas de una estrategia** con leads activos ⇒ se reevalúan, pero los que quedarían descartados **no se cierran**: reciben bloqueo “La regla «…» la descartaría — confirma”. → Tarea 9.
4. **Dashboard vacío o con poca muestra** ⇒ sin `NaN`/`Infinity`; “Aún no hay datos suficientes”; grupos con n < 5 marcados. → Tareas 6 y 7.
5. **Lead que retrocede o salta etapas** ⇒ cuenta una sola vez en su etapa máxima; días por etapa suman re-entradas. → Tareas 7 y 11.

---

### Task 1: Base del proyecto + vocabulario del pipeline

**Files:** scaffold (`package.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `postcss.config.mjs`, `src/app/*`, `vitest.config.ts`); modify `.gitignore` (`/data/`), `README.md` (mínimo); create `src/domain/pipeline.ts`; test `src/domain/pipeline.test.ts`.

**Interfaces — Produces (`pipeline.ts`):**
- `STAGES` (8, en orden), `type Stage`, `STAGE_LABELS`, `stageIndex(s)`.
- `SUBSTATES = { applied: ['sent','ack_generic','ack_role'], interviewing: ['interviews','technical_test','final_evaluation'], hired: ['signed','onboarding'] } as const`, `type Substate`, `SUBSTATE_LABELS`.
- `CLOSE_REASONS = ['discarded','rejected','no_response','paused','expired','declined']`, `CLOSE_REASON_LABELS`; `type OpportunityStatus = 'active'|'won'|'closed'`.
- `CHANNELS = ['ats','direct_message','referral','recruiter']`, `CHANNEL_LABELS`; `PRIORITIES = ['exception','high','medium','low']`, `PRIORITY_LABELS`; `OPPORTUNITY_KINDS = ['job','project','expert_network','hourly']`, `KIND_LABELS`; `ASSIGNEES = ['me','agent']`, `ASSIGNEE_LABELS`.
- `TASK_KINDS = ['qualify','prepare','send','follow_up','retry_send','resolve_blockers','screening_prep','interview_prep','offer_reply','reactivate','other']`.
- `type TaskDraft = { title: string; kind: TaskKind; assignee: Assignee; dueAt: Date }`.
- `DEFAULT_FOLLOW_UP_CADENCE = [5, 7]`.
- `defaultTaskFor(stage, now, opts?: { cadence?: number[]; assignees?: Partial<Record<Stage, Assignee>> }): TaskDraft | null` — discovered “Calificar” hoy; qualified “Preparar candidatura” hoy; preparing “Revisar y enviar postulación” hoy; applied = `followUpTask(0, …)`; screening “Preparar screening” +1; interviewing “Preparar entrevista” +1; offer “Responder la oferta” +3; hired `null`. Responsable por defecto `'me'`.
- `followUpTask(done: number, now, cadence?, assignee?)`: “Hacer seguimiento #N” a +cadence[done] días; agotada ⇒ “Sin respuesta: cerrar o reintentar” +7.
- `maxStageReached(stages: Stage[]): Stage`.

- [ ] **Scaffold:** `npx create-next-app@16.5.0 <scratchpad>/jas --ts --app --src-dir --tailwind --eslint --import-alias "@/*" --use-npm --yes`; copiar al repo menos `.git`, `README.md`, `.gitignore`; `name: "job-acquisition-system"`; instalar `vitest@5.1.2` (dev), `date-fns@4.4.0`, `zod@4.6.7`; scripts `dev: "next dev -p 3210"`, `start: "next start -p 3210"`, `typecheck`, `test: "vitest run"`; Vitest entorno `node`, `include: ['src/**/*.test.ts']`, alias `@`.
- [ ] **Pruebas** (`now = new Date(2026, 11, 7, 10, 0)`): etiquetas exactas (p. ej. `STAGE_LABELS.preparing === 'Preparación'`, `SUBSTATE_LABELS.ack_role === 'Acuse con cargo'`); cada `defaultTaskFor` con título, `kind` y fecha; `followUpTask(0)` +5, `(1)` +7, `(2)` “Sin respuesta…”, cadencia `[3]`; `assignees: { discovered: 'agent' }` cambia el responsable; `maxStageReached`.
- [ ] **Implementar**, **verificar** `npm test && npm run typecheck && npm run lint && npm run build`, **commit** `feat: scaffold Next.js app and pipeline vocabulary`.

### Task 2: Utilidades de datos (URL, dinero, clave)

**Files:** `src/domain/url.ts`, `money.ts`, `key.ts` + tests.

**Produces:**
- `normalizeUrl(raw): string | null` — https, sin `www.`, sin `/` final (salvo raíz), sin fragmento; quita `utm_*`, `ref`, `source`, `gh_src`, `lever-origin`, `trk`, `trackingId`; conserva el resto.
- `type SalaryInput = { min: number|null; max: number|null; currency: string; period: 'hour'|'month'|'year' }`; `toUsdMonth(s, fx: Record<string, number>, hoursPerMonth = 160): number | null` — usa `min ?? max`; USD = 1; moneda sin tipo de cambio ⇒ `null`; redondeo entero.
- `opportunityKey({ source, externalId, url, companyName, title }): string` — `'<source>:<externalId>'` si hay ID; si no `'url:<normalizada>'`; si no `'manual:<slug empresa>|<slug título>'` (minúsculas, sin acentos).

- [ ] **Pruebas:** `http://www.Example.com/jobs/123/?utm_source=x&gh_src=y#apply` ≡ `https://example.com/jobs/123`; `?gh_jid=42` se conserva; `'no es url'` ⇒ `null`. 60000 USD/año ⇒ 5000; 25 USD/hora ⇒ 4000; 3000 EUR/mes con `EUR: 1.1` ⇒ 3300; BRL sin tipo ⇒ `null`; solo `max` 4000/mes ⇒ 4000. Claves: `greenhouse:123`; URL; `manual:nimbus-labs|senior-backend-engineer` para “Nimbus Labs” / “Senior Backend Engineer”; acentos (“Ingeniería”) ⇒ `ingenieria`.
- [ ] Implementar · verificar · commit `feat: url, salary and opportunity key utilities`.

### Task 3: Motor de reglas + plantillas de estrategia

**Files:** `src/domain/rules.ts`, `src/domain/strategy-templates.ts`, `src/domain/score-criteria.ts` + tests.

**Also produces (`score-criteria.ts`, needed by the templates):** `SCORE_CRITERIA = ['fit','compensation','growth','company_quality','hire_probability']`, `CRITERION_LABELS` (Compatibilidad · Compensación · Crecimiento · Calidad de empresa · Probabilidad de contratación), `type Criterion`, `type SubScores = Record<Criterion, { score: number; reason: string }>`, `type Weights = Record<Criterion, number>`, `DEFAULT_WEIGHTS` (todos 1), `DEFAULT_THRESHOLD = 60`.

**Produces (`rules.ts`):**
- `RULE_FIELDS = ['days_since_posted','remote_from_country','contract_modes','salary_usd_month','reputation_rating','reputation_reviews','verified_official','company_list','company_is_consultancy','industry','role_type','seniority','opportunity_kind']`; `FIELD_LABELS` = Días desde publicación · Remoto desde tu país · Modalidades · Salario USD/mes · Reputación (nota) · Reputación (reseñas) · Verificada en sitio oficial · Lista de la empresa · Es consultora · Industria · Tipo de rol · Seniority · Tipo de oportunidad.
- `OPERATORS = ['lt','lte','gt','gte','eq','neq','in','not_in','any_in','none_in','is_true','is_false']` con etiquetas (`<`, `≤`, `>`, `≥`, `=`, `≠`, `está en`, `no está en`, `incluye alguna de`, `no incluye ninguna de`, `es sí`, `es no`).
- `EFFECTS = ['discard','needs_validation','requires_approval','alert','points','low_priority','plan_b','ready_without_asking']`; `EFFECT_LABELS` = Descartar · Por validar · Requiere tu aprobación · Alerta · Sumar puntos · Prioridad baja · Plan B · Lista sin consultar.
- `type Condition = { field: RuleField; operator: Operator; value?: number | string | string[] }`; `type Rule = { id: string; conditions: Condition[]; effect: Effect; points?: number; note?: string; enabled: boolean; onMissing: 'block' | 'skip' }` (condiciones con Y). `FIELD_DEFAULT_ON_MISSING`: `block` para días desde publicación, remoto desde tu país, modalidades y salario; `skip` para el resto. `company_list` nunca falta: vale `'none'` si la empresa no está en ninguna lista.
- `type LeadFacts = Partial<Record<RuleField, number | string | string[] | boolean | null>>`.
- `type RuleBlocker = { ruleId: string; kind: 'missing_data' | 'validation' | 'approval'; description: string }`.
- `type RuleResult = { outcome: 'discard'|'needs_validation'|'ok'; fired: { ruleId: string; effect: Effect; label: string }[]; blockers: RuleBlocker[]; alerts: string[]; points: number; lowPriority: boolean; planB: boolean; readyWithoutAsking: boolean; discardReason: string | null }`.
- `evaluateRules(facts: LeadFacts, rules: Rule[], approvedRuleIds?: string[]): RuleResult` — reglas desactivadas se ignoran. Si falta un dato de una regla con `onMissing: 'block'` y efecto discard/needs_validation/requires_approval ⇒ bloqueo `missing_data` “Falta dato: <etiqueta>” (uno por campo) y la regla no dispara; en los demás casos no dispara en silencio. `discard` ⇒ outcome discard, `discardReason = describeRule(regla)` (gana sobre todo); `needs_validation`/`requires_approval` ⇒ bloqueo (`note ?? describeRule`); **una regla cuyo `id` está en `approvedRuleIds` no produce ningún efecto ni bloqueo para ese lead (incluye discard: es la aprobación explícita de Andy para esa vacante)**; las comparaciones de texto (`eq`, `neq`, `in`, `not_in`, `any_in`, `none_in`) ignoran mayúsculas, acentos y espacios extremos; `ready_without_asking` solo vale si el outcome final es `ok`.
- `describeRule(rule): string` — p. ej. `'Si Días desde publicación > 21 → Descartar'`; varias condiciones unidas con `' y '`.

**Produces (`strategy-templates.ts`):** `type StrategyConfig = { name; description; goal: { roles: { name: string; priority: Priority }[]; industries: string[]; avoidIndustries: string[]; planBNote: string }; freeCriteria: string; sources: string[]; schedule: { days: number[]; time: string }; autonomy: { autoPrepare: boolean; maxPerRun: number }; companySuggestions: 'suggest'|'auto'; weights: Weights; threshold: number; rules: Rule[] }`; `STRATEGY_TEMPLATES: StrategyConfig[]`:
- **Búsqueda general** (días `[3,6]`, `10:00`; roles: IA aplicada/FDE Alta, backend senior/plataforma/integraciones Alta; industrias IA, SaaS B2B, devtools, e-commerce, MarTech; evitar pagos). Reglas: días > 21 → Descartar · remoto desde tu país = no → Descartar · verificada = no → Por validar (“Verificar en sitio oficial o ATS”) · modalidades no incluye ninguna de [direct, contractor, eor] → Descartar · salario < 2500 → Descartar · salario < 3000 → Requiere tu aprobación (“Salario entre piso y meta”) · lista = excluded → Descartar · industria = pagos y lista ≠ exception → Descartar · es consultora → Plan B · reputación < 3.75 → Alerta · reputación ≥ 4.0 → Lista sin consultar. `freeCriteria` con las señales rojas (guardias nocturnas, mantenimiento legado, rol demasiado comercial) y las 3 preguntas por finalista (qué hace la empresa; qué parte puedes demostrar con un caso real; qué requisito te deja fuera).
- **Nubank** (días `[1,4]`, `10:00`; mismas reglas salvo la de pagos).
- **Socios Anthropic (plan B)** (mismas reglas; todas sus empresas en lista `plan_b`).

- [ ] **Pruebas** (con las reglas de “Búsqueda general”): 30 días ⇒ discard con `discardReason === 'Si Días desde publicación > 21 → Descartar'`; remoto desconocido ⇒ needs_validation con `'Falta dato: Remoto desde tu país'`; salario 2800 ⇒ bloqueo `approval`, y con su `ruleId` aprobado ⇒ sin bloqueo; regla de descarte aprobada ⇒ no descarta; `'PAGOS'` coincide con `'Pagos'`; todo completo + reputación 4.2 + salario 3500 ⇒ ok y `readyWithoutAsking`; reputación 4.2 con salario desconocido ⇒ `readyWithoutAsking false`; pagos + `exception` ⇒ no descarta; pagos con lista `'none'` ⇒ discard; industria desconocida ⇒ sin bloqueo (`skip`); consultora ⇒ `planB`; regla desactivada ignorada; condición `none_in`.
- [ ] Implementar · verificar · commit `feat: strategy rules engine and default strategy templates`.

### Task 4: Puntaje y calificación

**Files:** `src/domain/qualification.ts` + test.

**Produces:** re-exporta desde `score-criteria.ts` (Task 3) `SCORE_CRITERIA`, `CRITERION_LABELS`, `SubScores`, `Weights`, `DEFAULT_WEIGHTS`, `DEFAULT_THRESHOLD`; `computeScore(sub, w, points = 0): number` (promedio ponderado redondeado + puntos de reglas, recortado 0–100; pesos todos 0 o negativos ⇒ `Error`); `type Qualification = { kind: 'ready'; score: number|null; readyWithoutAsking: boolean } | { kind: 'needs_validation'; score: number|null; blockers: RuleBlocker[] } | { kind: 'discard'; score: number|null; reason: string }`; `qualify(r: RuleResult, score: number | null, threshold: number): Qualification` (discard de reglas ⇒ discard; bloqueos ⇒ needs_validation; `score < threshold` ⇒ discard `'Puntaje 55 < umbral 60'`; sin puntaje decide solo por reglas).

- [ ] **Pruebas:** 80/60/70/90/50 iguales ⇒ 70; `fit: 3` ⇒ 73; +10 puntos ⇒ 80; 150 se recorta; pesos 0 ⇒ lanza; los cuatro caminos de `qualify`.
- [ ] Implementar · verificar · commit `feat: weighted scoring and qualification decision`.

### Task 5: Hoy (dominio)

**Files:** `src/domain/today.ts` + test.

**Produces:** `DEFAULT_STALL_DAYS: Record<Exclude<Stage,'hired'>, number>` = discovered 3 · qualified 3 · preparing 2 · applied 14 · screening 7 · interviewing 10 · offer 5; `type TodayLead = { id: number; status: OpportunityStatus; stage: Stage; stageChangedAt: Date; reactivateAt: Date|null; myOpenBlockers: number }`; `type TodayTask = { id: number; assignee: Assignee; status: 'open'|'done'|'cancelled'; dueAt: Date }`; `todayView<L extends TodayLead, T extends TodayTask>(leads: L[], tasks: T[], now: Date, stallDays): { decisions: { blocked: L[]; reactivate: L[] }; myTasks: { overdue: T[]; today: T[]; upcoming: T[] }; stalled: L[] }` (upcoming = próximos 7 días; listas ordenadas por fecha).

- [ ] **Pruebas:** tarea mía ayer 23:59 ⇒ overdue; hoy 00:00/23:59 ⇒ today; en 3 días ⇒ upcoming; en 8 ⇒ ninguna; tareas del agente o hechas ⇒ ninguna; activo con `myOpenBlockers > 0` ⇒ blocked; cerrado con `reactivateAt` hoy/pasado ⇒ reactivate, mañana ⇒ no; activo en Postulada hace 15 días ⇒ stalled, hace 13 ⇒ no; Contratado nunca stalled.
- [ ] Implementar · verificar · commit `feat: today view buckets`.

### Task 6: Embudo, cuello de botella y simulador

**Files:** `src/domain/funnel.ts`, `bottleneck.ts`, `simulator.ts` + tests.

**Produces:**
- `FUNNEL_STEPS = ['discovered','verified','qualified','preparing','applied','screening','interviewing','offer','hired']`, `FUNNEL_STEP_LABELS` (Descubiertas · Verificadas · Calificadas · En preparación · Postuladas · Screening · Entrevistas · Ofertas · Contrataciones); `type FunnelLead = { maxStage: Stage; verified: boolean; source: string }` (verificada = `verified` o `maxStage ≥ qualified`); `funnelCounts(leads)`; `type Transition = { from; to; fromCount; toCount; rate: number | null }`; `transitions(counts)` (8 pares); `keyRates(counts) → { appliedToScreening; appliedToOffer; appliedToHired }`; `sourceAttribution`; `channelAttribution(apps: { channel; respondedAt }[])`; `countLastNDays(dates, now, n = 7)`.
- `REFERENCE_RATES` por paso origen = discovered .70 · verified .43 · qualified .60 · preparing .85 · applied .20 · screening .50 · interviewing .20 · offer .33; `MIN_SAMPLE = 10`; `MIN_DISCOVERED_14D = 20`; `type Diagnosis = { id; problem; suggestion; severity; evidence }`; `diagnose({ transitions, reference?, discoveredLast14d, offerSalariesUsdMonth, floorSalaryUsdMonth })` — regla de tasa solo con `fromCount ≥ 10` y `rate < ref` (severidad `1 - rate/ref`); orden por severidad; `status` issues / insufficient_data / ok.
- Textos exactos (problema / sugerencia): volumen “Pocas vacantes descubiertas” / “Amplía tus fuentes: prospecta más empresas o agrega fuentes”; discovered “Muchas vacantes no se pueden verificar” / “Prioriza fuentes oficiales (ATS) y portales confiables”; verified “Pocas vacantes calificadas” / “Mejora la segmentación: ajusta tus estrategias y reglas”; qualified y preparing “Calificadas que no llegan a postularse” / “Prioriza las de mayor puntaje o sube el umbral para enfocarte”; applied “Muchas postulaciones sin respuesta” / “Mejora tu CV, la selección de vacantes y el contacto directo”; screening “Pocas entrevistas tras la evaluación inicial” / “Mejora tu comunicación profesional y tu pitch”; interviewing “Entrevistas que no terminan en oferta” / “Refuerza habilidades técnicas, diferenciación y presentación de resultados”; offer “Ofertas que no se cierran” / “Revisa tu mercado objetivo y tu negociación”; salario (≥ mitad de ofertas < piso) “Ofertas con salario bajo” / “Cambia tu mercado objetivo”.
- `simulate(applications, { toScreening, toInterview, toOffer, toHire })`; `initialRates(transitions, reference?)` (real si `fromCount ≥ 10`, si no referencia).

- [ ] **Pruebas:** embudo del documento (1000/700/300/150/30/15/3/1; en el fixture `preparing = 150`) ⇒ `keyRates` 0.2, 0.02, ≈0.00667; conteos vacíos ⇒ 8 transiciones con `rate: null`; lead que llegó a Calificada sin `verified` cuenta como verificado; diagnósticos (applied 40→2 ⇒ severidad 0.75; applied 5 ⇒ sin diagnóstico; descubiertas 5 ⇒ volumen; ofertas 2000/2400/3500 con piso 2500 ⇒ salario bajo; todo sobre referencia ⇒ ok); `simulate(150, .2/.5/.2/.33)` ⇒ 30, 15, 3, ≈0.99; `simulate(0)` ⇒ 0; `initialRates` real vs referencia.
- [ ] Implementar · verificar · commit `feat: funnel, bottleneck diagnosis and simulator`.

### Task 7: Análisis del dashboard (recorrido, qué funciona, por qué se detienen)

**Files:** `src/domain/insights.ts` + test.

**Produces:**
- `type JourneyInput = { status; stage; createdAt: Date; events: { at: Date; to: Stage }[]; openBlockers: number; endedAt: Date | null }`; `leadJourney(input, now, stallDays): { daysByStage: Partial<Record<Stage, number>>; daysInCurrentStage: number; situation: 'advancing'|'stalled'|'blocked'|'closed'|'won' }` (días enteros; re-entradas suman; prioridad won > closed > blocked > stalled > advancing). `SITUATION_LABELS` = Avanzando · Estancado · Bloqueado · Cerrado · Contratado.
- `GROUP_DIMENSIONS = ['channel','referral','cv_version','days_since_posted_at_apply','score_bucket','strategy','role_type','industry']` con etiquetas; `bucketDaysSincePosted(d)` ⇒ `'0–3'|'4–7'|'8–14'|'15+'|null`; `bucketScore(s)` ⇒ `'<60'|'60–74'|'75–89'|'90+'|null`.
- `type AppliedLead = { reachedScreening: boolean; dims: Record<GroupDimension, string | null> }`; `compareGroups(leads, dim, minN = 5): { overallRate: number|null; groups: { value: string; n: number; successes: number; rate: number|null; lift: number|null; enough: boolean }[] }` (`null` ⇒ “Sin dato”; orden: suficientes primero, luego por tasa).
- `whyStopped({ discardReasons: string[]; closed: { reason: CloseReason; maxStage: Stage }[] }): { topDiscardReasons: { label: string; count: number }[] /* top 5 */; closeReasonsByStage: Partial<Record<Stage, Partial<Record<CloseReason, number>>>> }`.
- `CAUSALITY_NOTE = 'Muestra asociaciones, no causas: compara grupos con al menos 5 casos.'`

- [ ] **Pruebas:** Descubierta 1 dic → Calificada 3 dic → Postulada 4 dic, hoy 20 dic ⇒ `{discovered 2, qualified 1, applied 16}`, stalled; con bloqueo ⇒ blocked; Postulada → Descubierta → Postulada suma ambas estancias; 6 referidos (3 éxitos) y 4 ATS (2) ⇒ referido `enough`, ATS no; lista vacía ⇒ `overallRate null`, sin `NaN`; `whyStopped` cuenta y ordena.
- [ ] Implementar · verificar · commit `feat: lead journey, group comparison and stop reasons`.

### Task 8: Esquema, cliente de BD, ajustes, perfil, estrategias y empresas

**Files:** `drizzle.config.ts`, `src/db/schema.ts`, `client.ts`, `testing.ts`, `src/db/repo/{settings,profile,strategies,companies}.ts`, `drizzle/*` (generado) + tests; `package.json` (`drizzle-orm@0.45.4 better-sqlite3@13.2.0`, dev `drizzle-kit@0.31.11 @types/better-sqlite3 tsx@4.23.15`; `db:generate`); `next.config.ts` (`serverExternalPackages: ['better-sqlite3']`).

**Produces — tablas** (todas: `id`, `userId`, `createdAt`, `updatedAt` en `timestamp_ms`):
- `settings` (fila única): `followUpCadence` [5,7], `stallDays` (DEFAULT_STALL_DAYS), `fxRates` json ({}), `hoursPerMonth` 160, `weeklyApplicationsGoal` 10, `baselineInterviewsPerWeek?`, `baselineAppliedToScreening?`, `backupDir?`, `backupKeep` 30, `lastBackupAt?`, `stageAssignees` json ({}).
- `profile`: `fullName`, `location` ('Quito, Ecuador'), `country` ('Ecuador'), `englishLevel` ('B2'), `targetSalaryUsdMonth` 3000, `floorSalaryUsdMonth` 2500, `contractModes` ['direct','contractor','eor'], `masterCv` (texto), `roleTypes` json string[].
- `cv_versions` (`label`, `fileName`, `text`, `status` 'allowed'|'forbidden', `notes`); `truth_rules` (`statement`); `forbidden_phrases` (`phrase`); `cases` (`title`, `context`, `actions`, `result`, `skills` json, `evidenceUrl?`); `skills` (`name`, `level` 'have'|'learning', `years?`).
- `strategies` (campos de `StrategyConfig` salvo reglas, + `active`); `strategy_rules` (`strategyId`, `position`, `conditions` json, `effect`, `points?`, `note?`, `enabled`, `onMissing` 'block'|'skip'). Al cargar, `Rule.id = String(strategy_rules.id)`; los ids de texto de las plantillas solo existen en memoria y pruebas.
- `companies`: `name` (único sin mayúsculas), `website?`, `careersUrl?`, `ats?`, `boardToken?`, `industry?`, `size?`, `isConsultancy` (false), `reputationRating?`, `reputationReviews?`, `reputationSourceUrl?`, `reputationOrigin?` ('search'|'manual'), `notes?`, `source` ('manual'|'import'|'agent').
- `company_lists`: `strategyId`, `companyId`, `list` ('included'|'excluded'|'exception'|'plan_b'), `status` ('accepted'|'suggested'); único (`strategyId`,`companyId`).
- `opportunities`: `companyId`, `strategyId?`, `title`, `kind`, `url?`, `normalizedUrl?`, `key` (único por usuario), `source`, `externalId?`, `description?`, `postedAt?`, `verified` (false), `verifiedUrl?`, `remoteFromCountry` ('yes'|'no'|null), `remoteNote?`, `contractModes` json?, `salaryMin?`, `salaryMax?`, `salaryCurrency?`, `salaryPeriod?`, `salaryType?`, `salaryUsdMonth?`, `seniority?`, `roleType?`, `requiredSkills` json?, `stage`, `substate?`, `status`, `priority` ('medium'), `planB`, `fraudFlag`, `readyWithoutAsking`, `qualification?`, `ruleResult` json?, `approvedRuleIds` json ([]), `score?`, `subScores` json?, `closeReason?`, `closeNote?`, `companyFeedback?`, `ourHypotheses?`, `doNotReapply` (false), `reactivateAt?`, `stageChangedAt`, `closedAt?`.
- `blockers`: `opportunityId`, `description`, `kind` ('missing_data'|'validation'|'approval'|'manual'), `resolver` ('me'|'agent'|'company'), `nextStep?`, `ruleId?`, `resolvedAt?`, `resolutionNote?`.
- `tasks`: `opportunityId?`, `title`, `kind`, `assignee`, `dueAt`, `status` ('open'|'done'|'cancelled'), `doneAt?`.
- `contacts` (`companyId`, `name`, `role?`, `kind` 'recruiter'|'hiring_manager'|'employee'|'referral', `sourceUrl?`, `email?`, `emailSourceUrl?`, `notes?`, `lastContactAt?`); `opportunity_contacts`.
- `applications` (`opportunityId`, `channel`, `contactId?`, `cvVersionId?`, `sentAt`, `substate`, `ackEvidence?`, `ackAt?`, `respondedAt?`, `note?`).
- `activities` (bitácora): `opportunityId?`, `companyId?`, `contactId?`, `type`, `author` ('me'|'agent'|'system'|'inbox'|'import'), `at`, `summary`, `evidence?`, `data` json.
- `offers` (`opportunityId` único, `salaryUsdMonth?`, `originalAmount?`, `currency`, `period`, `benefits?`, `contractMode?`, `deadline?`, `notes?`, `decision`); `documents` (`opportunityId`, `kind`, `title`, `content`, `status`, `cvVersionId?`) — vacía hasta la fase B.
- `client.ts`: `type DB`; `getDb()` (singleton en `globalThis`, crea `data/`, WAL, `foreign_keys = ON`, migra); `closeDb()`. `testing.ts`: `createTestDb()`.
- Repos: `getSettings/updateSettings`; `getProfile/updateProfile`; `ensureDefaultStrategies(db)` (crea las 3 plantillas si no hay ninguna), `listStrategies`, `getStrategy(db, id) → Strategy & { rules: Rule[] }`, `createStrategy(db, config)`, `updateStrategy`, `duplicateStrategy`, `setStrategyActive`, `addRule/updateRule/moveRule/removeRule`; `listCompanies(db) → (Company & { activeOpportunities: number })[]`, `createCompany` (`DuplicateCompanyError`), `findOrCreateCompany`, `updateCompany`, `setCompanyList(db, strategyId, companyId, list, status = 'accepted')`, `listCompanyLists(db, strategyId)`.

- [ ] **Pruebas:** ajustes y perfil por defecto (meta 3000, piso 2500) sin duplicar filas; `ensureDefaultStrategies` idempotente (3 estrategias, “Búsqueda general” con 11 reglas); `duplicateStrategy` copia reglas; empresa duplicada sin distinguir mayúsculas ⇒ error y `findOrCreateCompany` la devuelve; `setCompanyList` reemplaza la lista previa.
- [ ] Implementar (esquema → `npm run db:generate` → cliente → repos) · verificar · commit `feat: sqlite schema and settings, profile, strategies and companies repos`.

### Task 9: Repositorio de oportunidades

**Files:** `src/db/repo/opportunities.ts` + test.

**Consumes:** Tasks 1–4, 8. Toda mutación en `db.transaction` y con `activity` (autor por parámetro, `'me'` por defecto).

**Produces:**
- `type CreateOpportunityInput = { companyName: string; title: string; url?: string; source?: string; externalId?: string; description?: string; strategyId?: number; kind?: OpportunityKind; stage?: Stage }`.
- `createOpportunity(db, input, now?) → { ok: true; opportunity } | { ok: false; duplicateOfId: number }` — duplicado por `key` o por `normalizedUrl`; estrategia por defecto = primera activa; tarea por defecto.
- `type OpportunityFacts` = campos de datos del lead (`postedAt`, `verified`, `verifiedUrl`, `remoteFromCountry`, `remoteNote`, `contractModes`, salario + moneda + periodo + tipo, `seniority`, `roleType`, `requiredSkills`, `kind`, `description`, `priority`, `fraudFlag`).
- `buildLeadFacts(opp, company, list: CompanyList | null, now): LeadFacts`.
- `updateFacts(db, id, facts, opts?: { author? }, now?) → { opportunity; qualification: Qualification }` — recalcula `salaryUsdMonth` (con `settings.fxRates`), evalúa reglas de su estrategia, sincroniza bloqueos de reglas (resuelve los que ya no aplican, crea nuevos con `resolver: 'me'`), y aplica: discard ⇒ `closeOpportunity('discarded', { note: reason })`; ready y etapa Descubierta ⇒ `moveStage('qualified')`; needs_validation ⇒ asegura tarea “Resolver bloqueos”; sin bloqueos abiertos ⇒ completa las tareas “Resolver bloqueos” y, si el lead queda sin tareas abiertas, crea la de su etapa. Guarda `ruleResult`, `qualification`, `planB`, `readyWithoutAsking` (prioridad Baja si `lowPriority`).
- `requalify(db, id, opts?: { author?; fromReevaluation?: boolean }, now?) → Qualification` — núcleo compartido: evalúa reglas, sincroniza bloqueos y aplica la calificación (usado por `updateFacts`, `setScores`, `reevaluateStrategy` y `resolveBlocker` de la Task 10).
- `setScores(db, id, subScores, now?)` — guarda y recalifica igual que `updateFacts`.
- `reevaluateStrategy(db, strategyId, now?) → { changed: number; wouldDiscard: number }` — activos en Descubierta/Calificada; si quedaría descartado **no cierra**: bloqueo `approval` “La regla «…» la descartaría — confirma”.
- `moveStage(db, id, to, opts?: { substate?; task?: TaskDraft | null }, now?)` — lanza si no está activo; cancela tareas abiertas por defecto de la etapa anterior (las `other` quedan); `hired` ⇒ `won` sin tarea; si no, `task ?? defaultTaskFor(to, now, { cadence, assignees: settings.stageAssignees })`.
- `setSubstate(db, id, substate, evidence?, now?)`.
- `closeOpportunity(db, id, reason, opts?: { note?; companyFeedback?; ourHypotheses?; doNotReapply?; reactivateAt? }, now?)` — cancela tareas abiertas.
- `reactivateOpportunity(db, id, now?)` — vuelve a `active` en su etapa con tarea por defecto.
- `type PipelineCard` (id, título, empresa, etapa, subestado, estado, prioridad, estrategia, puntaje, salario USD/mes, `nextTask` {título, fecha, responsable}, bloqueos abiertos, marcas) ; `listPipeline(db, { archived: boolean; strategyId?; priority?; onlyNeedsValidation? })`.
- `getOpportunityDetail(db, id)` → oportunidad, empresa, lista, estrategia, reglas disparadas, bloqueos, tareas, postulaciones, contactos, oferta, documentos, bitácora (desc) — o `null`.

- [ ] **Pruebas:** URL con `www.`/`utm`/`/` final ⇒ `duplicateOfId`; misma fuente + externalId ⇒ duplicado; recién creada en Descubierta con tarea “Calificar”; `updateFacts` sin salario ⇒ bloqueo “Falta dato: Salario USD/mes” + tarea “Resolver bloqueos”, sigue en Descubierta; datos completos ⇒ Calificada + tarea “Preparar candidatura”; `postedAt` hace 30 días ⇒ cerrada `discarded` con la regla como nota; agregar regla más estricta + `reevaluateStrategy` ⇒ no se cierra, `wouldDiscard 1`, bloqueo de confirmación; `moveStage` cancela la tarea anterior; `hired` ⇒ won; cerrar cancela tareas y aparece en archivo; reactivar; **invariante** tras secuencia mixta: todo activo tiene tarea abierta; el módulo no exporta nada con `delete`/`remove`.
- [ ] Implementar · verificar · commit `feat: opportunities repository with rules, blockers and stages`.

### Task 10: Tareas, bloqueos, postulaciones, contactos, ofertas y bitácora

**Files:** `src/db/repo/{tasks,blockers,applications,contacts,offers,activities}.ts` + tests.

**Produces:**
- `addTask(db, input: TaskDraft & { opportunityId?: number })`; `completeTask(db, id, opts?: { next?: TaskDraft }, now?)` — si deja un activo sin tareas abiertas y no hay `next` ⇒ lanza `'Define la siguiente tarea'`; `rescheduleTask`; `cancelTask` (misma protección); `listTasks(db, { assignee?; status?; opportunityId? })`.
- `addManualBlocker(db, opportunityId, { description, resolver, nextStep? })`; `resolveBlocker(db, id, note, now?)` — si viene de una regla agrega su `ruleId` a `approvedRuleIds` (si es `missing_data`, agrega **todas** las reglas de la estrategia cuyas condiciones usan ese `field`) y recalifica con `requalify` (puede pasar a Calificada).
- `recordApplication(db, opportunityId, { channel, sentAt, contactId?, cvVersionId?, note? }, now?)` — versión `forbidden` ⇒ lanza `'Esa versión de CV está marcada como prohibida'`; si la etapa actual es anterior a Postulada, mueve a Postulada (Enviada) con `followUpTask(0, sentAt)`; si ya está en Postulada o después, solo registra; `recordFollowUp(db, opportunityId, now?)`; `setAck(db, applicationId, { type: 'generic'|'role', evidence: string, at: Date })` ⇒ subestado; `markResponse(db, applicationId, at)`.
- `addContact(db, input)` — `email` sin `emailSourceUrl` ⇒ lanza `'Solo se guardan correos publicados: agrega la fuente'`; `linkContact(db, opportunityId, contactId)`; `listContacts(db)` (con empresa, nº de oportunidades, último contacto, próxima tarea).
- `upsertOffer(db, opportunityId, input, now?)` — normaliza a USD/mes y mueve a Oferta si aún no está.
- `addNote(db, { opportunityId?, companyId?, contactId?, summary, evidence?, author })`.

- [ ] **Pruebas:** completar la única tarea sin `next` lanza, con `next` pasa; resolver bloqueo de aprobación de salario ⇒ Calificada y `reevaluateStrategy` posterior no lo repone; CV prohibido rechazado; correo sin fuente rechazado; acuse genérico vs con cargo; dos seguimientos ⇒ “Sin respuesta: cerrar o reintentar”; oferta en EUR/año normalizada.
- [ ] Implementar · verificar · commit `feat: tasks, blockers, applications, contacts, offers and notes`.

### Task 11: Datos del dashboard + datos de ejemplo

**Files:** `src/db/repo/dashboard.ts`, `scripts/seed.ts` + test; `package.json` (`seed: "tsx scripts/seed.ts"`).

**Produces:** `loadDashboardData(db, { strategyId?: number; from?: Date }, now?) → { funnelLeads: FunnelLead[]; journeys: (JourneyInput & { id; title; companyName })[]; appliedLeads: AppliedLead[]; whyStopped: { discardReasons: string[]; closed: { reason; maxStage }[] }; discoveredLast14d: number; offerSalariesUsdMonth: number[]; applicationDates: Date[]; interviewDates: Date[]; profile; settings }` — `maxStage` desde actividades `stage_change`; dimensiones de `appliedLeads` desde la postulación más antigua (canal, referido sí/no, etiqueta de CV, días desde publicación al postular, puntaje, estrategia, tipo de rol, industria).

- [ ] **Pruebas:** Descubierta→Postulada→Entrevistas→Postulada ⇒ `maxStage interviewing` una vez; cerrada tras Screening cuenta en Screening; `discoveredLast14d` excluye una de hace 20 días; filtro por estrategia; dimensiones pobladas.
- [ ] **Seed:** `npm run seed` (rechaza si hay datos salvo `--reset`): empresas ficticias (Nimbus Labs, Orbital Pay, Quantia Health, Lumen Data, Atlas Robotics, Verde Energy), ~35 leads en las 3 estrategias y todas las etapas, con bloqueos, tareas Yo/Agente, estancados, reactivación vencida, cierres con feedback, postulaciones en 4 canales y 2 versiones de CV, una oferta. Verificar con `JAS_DB_PATH=<scratchpad>/seed.db npm run seed`.
- [ ] Commit `feat: dashboard data loader and sample seed`.

### Task 12: Estructura de UI + Hoy + captura rápida

**Files:** `src/components/ui/{button,badge,card,dialog,field,tabs}.tsx` (Tailwind propio; `dialog` sobre `<dialog>`), `src/components/nav.tsx`, `src/components/quick-capture.tsx`, `src/components/today/*`, `src/app/layout.tsx`, `src/app/page.tsx` (Hoy), `src/app/actions/{opportunities,tasks}.ts`; `package.json` (`lucide-react@1.88.0`).

**Produces (acciones `'use server'`, validan con zod, `revalidatePath`):** `createOpportunityAction(input) → { ok: true; id } | { ok: false; duplicateOfId } | { ok: false; error }`; `addTaskAction`, `completeTaskAction(id, next?)`, `rescheduleTaskAction`, `resolveBlockerAction(id, note)`, `reactivateAction(id)`.

Comportamiento: nav `Hoy · Pipeline · Dashboard | Empresas · Contactos · Estrategias | Perfil · Ajustes`; botón global “+ Oportunidad” (empresa, título, URL, descripción, estrategia; duplicado ⇒ “Ya está en tu pipeline” + enlace). **Hoy**: *Necesita tu decisión* (bloqueos míos agrupados por lead con “Resolver”, reactivaciones vencidas); *Tus tareas* (Atrasadas en rojo / Hoy / Próximos 7 días; completar pide la siguiente cuando es la última); *Lo que hizo el agente* (estado vacío “Los agentes llegan en una próxima fase”); *Estancados* (días en etapa vs umbral).

- [ ] Implementar · `npm run typecheck && npm run lint && npm run build`.
- [ ] **Smoke (Playwright en scratchpad, no se commitea)** con seed: 4 secciones visibles; crear lead y ver “Calificar” en Tus tareas; misma URL con `?utm_source=x` ⇒ “Ya está en tu pipeline”; completar la única tarea exige siguiente. Capturas 1280 px y 390 px.
- [ ] Commit `feat: app shell, today screen and quick capture`.

### Task 13: Pipeline

**Files:** `src/app/pipeline/page.tsx`, `src/components/pipeline/{board,card,move-dialog,close-dialog,archive-list,filters}.tsx`, `src/app/actions/opportunities.ts`; `package.json` (`@dnd-kit/core@6.3.1`).

**Produces:** `moveStageAction(id, to, task: { title; assignee; dueAt: string } | null, substate?)`, `closeOpportunityAction(id, reason, { note?, companyFeedback?, ourHypotheses?, doNotReapply?, reactivateAt? })`.

Comportamiento: 8 columnas con contador; tarjeta = empresa, título, prioridad, puntaje, USD/mes, subestado, próxima tarea + responsable + fecha (roja si vencida), nº de bloqueos, marcas (Verificada, Por validar, Lista para postular, Lista sin consultar, Plan B, Posible fraude); filtros estrategia / prioridad / solo Por validar / tipo. Arrastrar abre diálogo con la tarea por defecto editable (Contratado sin tarea); menú “Mover a…”/“Cerrar…” sin arrastrar. Cerrar pide motivo, nota, feedback separado y “no volver a postular”. `?archivo=1`: cerradas con motivo, feedback, reactivación y “Reactivar”.

- [ ] Implementar · verificar · **smoke:** 8 encabezados exactos; mover por menú a Calificada ⇒ “Preparar candidatura”; cerrar como Rechazada con feedback ⇒ en archivo; reactivar.
- [ ] Commit `feat: pipeline board with filters, move and close dialogs`.

### Task 14: Detalle del lead

**Files:** `src/app/oportunidades/[id]/page.tsx`, `src/components/opportunity/{header,facts-form,rules,blockers,scores,tasks,applications,contacts,offer,documents,log,close}.tsx`, `src/app/actions/opportunities.ts`.

**Produces:** `updateFactsAction(id, facts)`, `previewRulesAction(id, facts) → RuleResult` (no guarda), `setScoresAction`, `recordApplicationAction`, `recordFollowUpAction`, `setAckAction`, `markResponseAction`, `upsertOfferAction`, `addContactAction`, `linkContactAction`, `addNoteAction`, `addManualBlockerAction`.

Comportamiento: encabezado (título, empresa, etapa + subestado, prioridad, estrategia, puntaje, marcas, “Abrir vacante” ↗); **Datos** (formulario de hechos con USD/mes calculado y vista previa en vivo de reglas); **Reglas** disparadas con su efecto; **Bloqueos** (qué, quién, siguiente paso, Resolver con nota); **Puntaje** (5 subpuntajes + razones, editables); **Tareas**; **Postulaciones** (canal, CV usado —las prohibidas no aparecen—, subestado y evidencia de acuse); **Contactos**; **Oferta**; **Documentos** (vacío hasta B); **Bitácora** (autor, evidencia); **Cierre/Reactivar**. `notFound()` si no existe.

- [ ] Implementar · verificar · **smoke:** quitar el salario ⇒ vista previa “Falta dato: Salario USD/mes”, guardar ⇒ bloqueo en Hoy; resolver ⇒ Calificada; registrar envío por Mensaje directo ⇒ Postulada (Enviada) y “Hacer seguimiento #1”; `/oportunidades/99999` ⇒ 404.
- [ ] Commit `feat: opportunity detail with facts, rules, blockers and applications`.

### Task 15: Empresas, Contactos y Estrategias

**Files:** `src/app/empresas/page.tsx`, `src/app/contactos/page.tsx`, `src/app/estrategias/page.tsx`, `src/app/estrategias/[id]/page.tsx`, `src/components/{companies,contacts,strategies}/*`, `src/app/actions/{companies,contacts,strategies}.ts`.

Comportamiento: **Empresas** — tabla (nombre, ATS, industria, consultora, reputación con origen, listas por estrategia, oportunidades activas) + alta/edición (duplicado ⇒ “Esa empresa ya existe”). **Contactos** — tabla (nombre, cargo, tipo, empresa, fuente, correo solo con fuente, último contacto, próxima tarea). **Estrategias** — lista (activa/pausada, horario, nº reglas, leads activos), “Nueva desde plantilla”, “Duplicar”; editor por secciones: Objetivo, Empresas (listas), **Reglas** (lista ordenada en lenguaje “Si … → …”, agregar/editar/activar/reordenar; toda regla exige al menos una condición; botón “Aplicar a leads activos” muestra `changed`/`wouldDiscard`), Criterio para el agente, Fuentes, Horario, Autonomía (preparar automático + tope), Puntaje (pesos + umbral).

- [ ] Implementar · verificar · **smoke:** crear regla “Si Seniority = junior → Descartar” en Búsqueda general, aplicar ⇒ mensaje con conteos y leads con bloqueo de confirmación (no cerrados); empresa duplicada ⇒ mensaje.
- [ ] Commit `feat: companies, contacts and strategy editor`.

### Task 16: Perfil, Ajustes y respaldo

**Files:** `src/lib/cv.ts`, `src/db/repo/{profile-extras,backup}.ts`, `src/instrumentation.ts`, `src/app/perfil/page.tsx`, `src/app/ajustes/page.tsx`, `src/components/{profile,settings}/*`, `src/app/actions/{profile,settings}.ts` + tests; `package.json` (`unpdf@2.2.3`).

**Produces:**
- `extractCvText(pdf: Uint8Array) → { ok: true; text } | { ok: false; error: 'No se pudo extraer texto del PDF. Pega tu CV como texto.' }` (máx. 5 MB ⇒ `'El archivo supera 5 MB.'`).
- CRUD: `addCvVersion/setCvVersionStatus/listCvVersions`, `addTruthRule/removeTruthRule`, `addForbiddenPhrase/removeForbiddenPhrase`, `addCase/updateCase/listCases`, `addSkill/updateSkill/listSkills`.
- `backupNow(db, dir, now) → Promise<string>` (archivo `jas-YYYY-MM-DD.db` con `db.backup()`; poda a `backupKeep`; guarda `lastBackupAt`); `isBackupDue(settings, now)` (> 24 h); `listBackups(dir)`; `restoreBackup(dir, file) → Promise<void>` (copia la BD actual a `jas-antes-de-restaurar-<fecha>.db`, cierra, reemplaza, reabre); `src/instrumentation.ts` (`register()`) ejecuta el respaldo si toca al arrancar el servidor, solo cuando `process.env.NEXT_RUNTIME === 'nodejs'` y con `import()` dinámico. Carpeta por defecto: iCloud Drive (`~/Library/Mobile Documents/com~apple~CloudDocs/JobAcquisitionSystem/respaldos`) si existe, si no `data/respaldos`.

Comportamiento: **Perfil** — Datos básicos; Salario (meta/piso USD/mes); Modalidades; CV maestro (texto con secciones estándar Summary, Experience, Skills, Education, Languages; “Importar desde PDF”); Versiones de CV (subir PDF, etiqueta, permitida/prohibida); Reglas de veracidad y frases prohibidas; Banco de casos; Habilidades (tengo/aprendiendo); Tipos de rol. **Ajustes** — Cadencia de seguimiento, días para “Estancado” por etapa, responsable por etapa, tipos de cambio a USD y horas/mes, metas y línea base, Respaldo (carpeta, conservar, “Respaldar ahora”, lista, “Restaurar”).

- [ ] **Pruebas:** PDF inválido ⇒ error y CV sin cambios; PDF > 5 MB ⇒ error; `backupNow` crea el archivo y poda a `keep`; `isBackupDue`; `restoreBackup` conserva la copia previa y la BD restaurada tiene los datos del respaldo.
- [ ] Implementar · verificar · **smoke:** guardar piso 2600 y recargar ⇒ persiste; “Respaldar ahora” ⇒ aparece en la lista.
- [ ] Commit `feat: profile, settings and daily backup`.

### Task 17: Dashboard

**Files:** `src/app/dashboard/page.tsx`, `src/components/dashboard/{filters,journey-table,funnel-bars,key-rates,diagnosis,simulator,what-works,why-stopped,weekly}.tsx`.

Comportamiento: filtros estrategia y período (30 días / 90 días / todo). Pestañas: **Recorrido** (tabla de leads activos y recientes: etapa, días en etapa, días por etapa como barras pequeñas, situación con color, enlace); **Embudo** (barras por paso con conteo y % de paso, “—” sin base; tasas clave; diagnóstico principal + otros; simulador con 4 controles inicializados con `initialRates`, resultados con 2 decimales, nota “Valores esperados matemáticamente, no resultados garantizados.” y “Restablecer”; atribución por fuente y canal; semana vs meta y línea base); **Qué funciona** (selector de dimensión, tabla de grupos con n, tasa, diferencia vs promedio, grupos con n < 5 atenuados y `CAUSALITY_NOTE`); **Por qué se detienen** (reglas que más descartan, motivos de cierre por etapa, últimos feedback separando empresa vs hipótesis).

- [ ] Implementar · verificar · **smoke:** con seed: Recorrido muestra situaciones; Embudo 9 barras; simulador 150 + 20/50/20/33 ⇒ 30.00 / 15.00 / 3.00 / 0.99; Qué funciona por canal; con BD vacía “Aún no hay datos suficientes” y ningún `NaN`.
- [ ] Commit `feat: dashboard with journey, funnel, what works and stop reasons`.

### Task 18: README, verificación final y push

- [ ] **README** en español: qué es; requisitos (Node 22, macOS); `npm install`; `npm run dev` (http://localhost:3210); `npm run seed` (`--reset`); dónde vive la BD y los respaldos; cómo usar Hoy, Pipeline, Estrategias y Dashboard; qué viene en las fases C, B y D.
- [ ] **Verificar:** `npm run lint && npm run typecheck && npm test && npm run build`; repetir los smoke de las Tareas 12–17; enviar a Andy capturas de Hoy, Pipeline, detalle de un lead y Dashboard.
- [ ] Commit `docs: README for phase A` y `git push -u origin claude/awesome-edison-tgm3dz` (reintentos con backoff ante errores de red).

---

## Verificación de punta a punta (fase A)

1. `npm test` — dominio y repos (reglas, calificación, invariantes, dashboard, respaldo).
2. `npm run build && JAS_DB_PATH=<scratchpad>/seed.db npm run seed && npm start` — recorrer: capturar lead → completar datos → ver bloqueo en Hoy → resolver → Calificada → registrar envío → seguimiento → cerrar con feedback → reactivar → ver todo reflejado en Dashboard.
3. Editar una regla y aplicarla: ningún lead se cierra solo.
4. Respaldo: “Respaldar ahora”, restaurar y comprobar datos.

## Al salir del modo plan

1. Reescribir `docs/superpowers/specs/2026-12-06-job-acquisition-system-design.md` con las secciones Contexto → Fases de este documento y guardar la Fase A en `docs/superpowers/plans/2026-12-06-jas-fase-a-nucleo.md`; commit `docs: design spec and phase A plan`.
2. Preguntar método de ejecución (Native recomendado: 18 tareas muy encadenadas por interfaces).
3. Al terminar cada fase, escribir el plan detallado de la siguiente (C → B → D) con la skill writing-plans.
