import type { Assignee, Stage, TaskKind } from '@/domain/pipeline'

/** Default next task for a stage, as plain data for the client (dueAt is `YYYY-MM-DDTHH:mm`). */
export type StageDefault = { title: string; kind: TaskKind; assignee: Assignee; dueAt: string } | null

export type StageDefaults = Record<Stage, StageDefault>
