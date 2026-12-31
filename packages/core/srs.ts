export const REVIEW_STEPS = [1, 3, 7, 15, 30, 60]
export type ReviewRating = 'again' | 'hard' | 'good' | 'easy'

export function reviewSchedule(currentStep: number | null | undefined, rating: string, nowMs = Date.now()) {
  let step = currentStep || 0
  if (rating === 'again') step = 0
  else if (rating === 'hard') step = Math.max(0, step)
  else if (rating === 'good') step = Math.min(REVIEW_STEPS.length - 1, step + 1)
  else step = Math.min(REVIEW_STEPS.length - 1, step + 2)
  const days = rating === 'again' ? 0.04 : REVIEW_STEPS[step] * (rating === 'hard' ? 0.5 : 1)
  const mastery = Math.min(5, step + (rating === 'again' ? 0 : 1))
  return { step, mastery, days, nextReviewAt: new Date(nowMs + days * 86400000).toISOString() }
}
