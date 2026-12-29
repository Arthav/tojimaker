import { z } from 'zod'
import { isHold, units, type Data, type Practice } from './model'
import { skillList, skillTree, trialAmount, type Branch } from './progression'

// Omitted means skipped. Zero means the first step was too hard.
export const assessmentDraft = z.object({
  wall: z.int().min(0).max(4).optional(),
  sit: z.int().min(0).max(4).optional(),
  brace: z.int().min(0).max(3).optional(),
  hang: z.int().min(0).max(3).optional(),
  load: z.number().min(0.1).max(999).optional(),
  unit: z.enum(units).optional(),
  capacity: z.partialRecord(z.enum(skillList), z.int().positive().max(999)).optional(),
})
export type Assessment = z.infer<typeof assessmentDraft>
export type Family = Branch['key']

export function availableSteps(branch: Branch) {
  const firstLimit = branch.nodes.findIndex((node) => !!node.limit)
  return firstLimit < 0 ? branch.nodes : branch.nodes.slice(0, firstLimit)
}

// Preview and save run the same selection against the latest plan limits.
export function assessmentPatch(data: Data, today: string, results: Assessment): Partial<Data> {
  if (data.active || data.hold) return {}
  const entries: Practice[] = []
  const patch: Partial<Data> = {}
  for (const branch of skillTree(data, today)) {
    const level = results[branch.key]
    const allowed = availableSteps(branch)
    if (level === undefined || !allowed.length) continue
    if (branch.key === 'hang') patch.bar = true
    for (const { move } of allowed.slice(0, Math.max(1, level))) {
      if (move === 'goblet' && !results.load) continue
      const amount = trialAmount(move)
      const capacity = move === branch.nodes[level - 1]?.move ? results.capacity?.[move] : undefined
      const validCapacity =
        capacity && Number.isInteger(capacity) && capacity >= amount && capacity <= 999
      const promoted =
        branch.working && level > branch.working.level && move === branch.nodes[level - 1]?.move
      entries.unshift({
        move,
        day: today,
        unit: move === 'goblet' ? (results.unit ?? data.profile.unit) : data.profile.unit,
        ...(promoted && {
          promotion: {
            capacity: validCapacity ? capacity : amount,
            effort: 'comfortable' as const,
            workouts: data.history.length,
          },
        }),
        assessment: {
          workouts: data.history.length,
          comfortable: level > 0,
          ...(validCapacity ? { capacity } : {}),
        },
        ...(level === 0 ? {} : isHold(move) ? { held: amount } : { reps: amount }),
        ...(move === 'goblet' ? { load: results.load } : {}),
      })
    }
  }
  if (entries.length) patch.practice = [...entries, ...(data.practice ?? [])]
  return patch
}
