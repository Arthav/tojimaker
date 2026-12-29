import { useLayoutEffect, useState } from 'react'
import { z } from 'zod'
import { setupChoices, type Profile } from './model'
import { assessmentDraft, type Assessment } from './assessment'

// Optional follow-ups share a progress marker with their parent question.
export const quickQuestions = ['ability', 'equipment', 'movement', 'minutes'] as const
export const questions = ['build', ...quickQuestions, 'days', 'weeks'] as const
export const guidedQuestions = ['build', 'ability', 'focus', 'gear', 'schedule'] as const
const followUps = ['upper', 'lower', 'weight', 'goal'] as const
const steps = z.enum([...questions, 'focus', 'gear', 'schedule', ...followUps, 'review'])
export type SetupStep = z.infer<typeof steps>
export type Question = Exclude<SetupStep, 'review'>

export function nextStep(step: SetupStep): SetupStep {
  if (step === 'upper') return 'lower'
  if (step === 'lower') return 'minutes'
  if (step === 'weight') return 'goal'
  if (step === 'goal' || step === 'review') return 'review'
  const current = (questions as readonly string[]).indexOf(step)
  return current < 0 ? 'review' : (questions[current + 1] ?? 'review')
}

// The guided flow groups related choices. The quick editor still has individual pages.
export function nextGuidedStep(step: SetupStep): SetupStep {
  if (step === 'lower') return 'schedule'
  const current = (guidedQuestions as readonly string[]).indexOf(step)
  return current < 0 ? nextStep(step) : (guidedQuestions[current + 1] ?? 'review')
}

// Older tabs stored only the index of a whole page. New entries keep the
// question separate from the number of Back presses, which varies by path.
function position(state: History['state']) {
  if (
    !state?.setupId ||
    !Number.isInteger(state.step) ||
    state.step < 0 ||
    state.step > questions.length + followUps.length
  )
    return
  const legacy = ['build', 'ability', 'minutes', 'review']
  const question = steps.safeParse(state.question ?? legacy[state.step])
  if (question.success) return { step: state.step as number, question: question.data }
}

// One tab-local draft serves every history entry, so Back keeps later edits.
const key = 'tojimaker.setup'
const draft = z.object({
  id: z.number(),
  guided: z.boolean(),
  selected: z.boolean(),
  timeChosen: z.boolean(),
  choices: setupChoices,
  assessment: assessmentDraft.optional(),
})

export function readSetupDraft() {
  try {
    const state = history.state
    const current = position(state)
    if (!current) return
    const saved = draft.parse(JSON.parse(sessionStorage.getItem(key) ?? 'null'))
    if (saved.id === state.setupId) return { ...saved, ...current }
  } catch {
    // Storage can be blocked or contain an older draft. The form still works in memory.
  }
}

export function clearSetupDraft() {
  try {
    sessionStorage.removeItem(key)
  } catch {
    // Saving or cancelling a plan must also work without session storage.
  }
}

export function useSetupSteps(
  restored: ReturnType<typeof readSetupDraft>,
  guided: boolean,
  selected: boolean,
  timeChosen: boolean,
  profile: Profile,
  assessment?: Assessment,
) {
  const [id] = useState(() => restored?.id ?? Date.now())
  const [{ step, question }, setPosition] = useState(() => ({
    step: restored?.step ?? 0,
    question: restored?.question ?? 'build',
  }))
  const validDays = profile.days.length > 0 && profile.days.length < 7
  useLayoutEffect(() => {
    if (history.state?.setupId !== id)
      history.replaceState({ setupId: id, step: 0, question: 'build' }, '')
    function navigate(event: PopStateEvent) {
      if (event.state?.setupId !== id) return
      const target = position(event.state)
      if (!target) return
      // Forward can still lead to later questions after the week was cleared.
      if (!validDays && ['weeks', 'weight', 'goal', 'review'].includes(target.question)) {
        history.go(step - target.step)
        return
      }
      setPosition(target)
    }
    window.addEventListener('popstate', navigate)
    return () => window.removeEventListener('popstate', navigate)
  }, [id, validDays, step])
  useLayoutEffect(() => {
    try {
      const choices = setupChoices.parse(profile)
      sessionStorage.setItem(
        key,
        JSON.stringify({ id, guided, selected, timeChosen, choices, assessment }),
      )
    } catch {
      // The browser history still works for this visit.
    }
  }, [id, guided, selected, timeChosen, profile, assessment])

  function next(to = nextGuidedStep(question)) {
    const target = { step: step + 1, question: to }
    history.pushState({ setupId: id, ...target }, '')
    setPosition(target)
  }
  function leave(done: () => void) {
    clearSetupDraft()
    // Return to the original entry so saved steps cannot trap the next browser Back.
    if (step && history.length > step && history.state?.setupId === id) {
      window.addEventListener('popstate', done, { once: true })
      history.go(-step)
    } else done()
  }
  return { question, next, leave, validDays }
}
