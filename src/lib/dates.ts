/**
 * Days are handled as local "YYYY-MM-DD" keys and months as "YYYY-MM".
 * They sort correctly as text and double as Firestore document ids.
 */
const pad = (n: number) => String(n).padStart(2, '0');

export const dayKey = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const hourKey = (date: Date) => pad(date.getHours());

export const monthOf = (day: string) => day.slice(0, 7);

/** Local midnight of a day key, or of the first day of a month key. */
export function toDate(key: string): Date {
  const [year = 1970, month = 1, day = 1] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function addDays(day: string, count: number): string {
  const date = toDate(day);
  date.setDate(date.getDate() + count);
  return dayKey(date);
}

export function addMonths(month: string, count: number): string {
  const date = toDate(month.slice(0, 7));
  date.setMonth(date.getMonth() + count);
  return dayKey(date).slice(0, 7);
}

/** Weeks run Monday to Sunday. */
export function startOfWeek(day: string): string {
  return addDays(day, -((toDate(day).getDay() + 6) % 7));
}

export function daysInMonth(month: string): number {
  const date = toDate(month.slice(0, 7));
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}

const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat('en-IN', options);
  return (value: string | Date) => formatter.format(typeof value === 'string' ? toDate(value) : value);
};

/** 26 Dec */
export const shortDay = format({ day: 'numeric', month: 'short' });
/** Sat, 26 Dec */
export const weekdayAndDay = format({ weekday: 'short', day: 'numeric', month: 'short' });
/** Saturday, 26 December */
export const longDay = format({ weekday: 'long', day: 'numeric', month: 'long' });
/** 26 Dec 2026 */
export const fullDate = format({ day: 'numeric', month: 'short', year: 'numeric' });
export const weekdayShort = format({ weekday: 'short' });
export const weekdayLong = format({ weekday: 'long' });
/** Always three letters: en-IN would write "Sept", which is too wide under a bar. */
const monthName = format({ month: 'short' });
export const monthShort = (value: string | Date) => monthName(value).slice(0, 3);
export const monthLong = format({ month: 'long' });
/** December 2026 */
export const monthAndYear = format({ month: 'long', year: 'numeric' });
/** 5:32 pm */
export const clock = format({ hour: 'numeric', minute: '2-digit', hour12: true });

/** 0 -> 12 am, 17 -> 5 pm */
export function hourLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  return `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'am' : 'pm'}`;
}

/** Today, Yesterday, or Sat, 26 Dec */
export function dayLabel(day: string, today: string): string {
  if (day === today) return 'Today';
  if (day === addDays(today, -1)) return 'Yesterday';
  return day.slice(0, 4) === today.slice(0, 4) ? weekdayAndDay(day) : fullDate(day);
}
