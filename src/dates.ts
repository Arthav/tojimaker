// Local calendar keys avoid shifting a weigh-in or session across midnight in UTC.
export function localDay(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('-')
}
export const dateOf = (day: string) => new Date(day + 'T12:00:00')
export function shift(day: string, by: number) {
  const date = dateOf(day)
  date.setDate(date.getDate() + by)
  return localDay(date)
}
export const weekday = (day: string) => (dateOf(day).getDay() + 6) % 7
export const daysBetween = (earlier: string, later: string) =>
  Math.round((dateOf(later).getTime() - dateOf(earlier).getTime()) / 86_400_000)
export const pretty = (
  day: string,
  opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' },
) => dateOf(day).toLocaleDateString('en-US', opts)
export const weekNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const clock = (s: number) =>
  Math.floor(s / 60)
    .toString()
    .padStart(2, '0') +
  ':' +
  (s % 60).toString().padStart(2, '0')
