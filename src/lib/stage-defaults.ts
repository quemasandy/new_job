import { defaultTaskFor, STAGES, type Assignee, type Stage, type TaskKind } from '../domain/pipeline'
import type { Settings } from '../db/schema'
import { toLocalInput } from './format'

/** Default next task for a stage, as plain data for the client (dueAt is `YYYY-MM-DDTHH:mm`). */
export type StageDefault = { title: string; kind: TaskKind; assignee: Assignee; dueAt: string } | null

export type StageDefaults = Record<Stage, StageDefault>

/** The default task of every stage, computed on the server so the client never needs the cadence. */
export function computeStageDefaults(
  settings: Pick<Settings, 'followUpCadence' | 'stageAssignees'>,
  now: Date,
): StageDefaults {
  return Object.fromEntries(STAGES.map((stage) => {
    const draft = defaultTaskFor(stage, now, { cadence: settings.followUpCadence, assignees: settings.stageAssignees })
    return [stage, draft ? { title: draft.title, kind: draft.kind, assignee: draft.assignee, dueAt: toLocalInput(draft.dueAt) } : null]
  })) as StageDefaults
}
