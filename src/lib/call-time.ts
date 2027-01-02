/**
 * A call's length as typed, in seconds. The accepted forms match the backend:
 *   "4:19" → 259s (MM:SS), "4.19" → 259s (MM.SS), "4m19s" → 259s,
 *   "259" → 259s (a bare number is seconds, not minutes), "4:19:30" → H:M:S.
 * Overflow carries ("7:89" → 529s). Empty is 0. null when it can't be read.
 */
export function parseCallTime(text: string): number | null {
  const typed = text.trim().toLowerCase();
  if (!typed) return 0;
  const hours = /^(\d{1,3}):(\d{1,2}):(\d{1,2})$/.exec(typed);
  if (hours) {
    return Number(hours[1]) * 3600 + Number(hours[2]) * 60 + Number(hours[3]);
  }
  const minutesSeconds = /^(\d{1,3}):(\d{1,2})$/.exec(typed);
  if (minutesSeconds) {
    return Number(minutesSeconds[1]) * 60 + Number(minutesSeconds[2]);
  }
  const minutesDotSeconds = /^(\d{1,3})\.(\d{1,2})$/.exec(typed);
  if (minutesDotSeconds) {
    const seconds = minutesDotSeconds[2].padStart(2, "0").slice(0, 2);
    return Number(minutesDotSeconds[1]) * 60 + Number(seconds);
  }
  const minutesLettersSeconds = /^(\d{1,3})m(\d{1,3})s$/.exec(typed);
  if (minutesLettersSeconds) {
    return Number(minutesLettersSeconds[1]) * 60 + Number(minutesLettersSeconds[2]);
  }
  if (/^\d{1,9}$/.test(typed)) return Number(typed);
  return null;
}
