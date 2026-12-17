// The formats of the dates of the pages

const DATE = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const DATE_TIME = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const RELATIVE = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

export function formatDate(date: Date): string {
    return DATE.format(date);
}

export function formatDateTime(date: Date): string {
    return DATE_TIME.format(date);
}

/// When, relative to now, e.g. 3 days ago
export function formatAgo(date: Date, now: Date = new Date()): string {
    const seconds = (date.getTime() - now.getTime()) / 1000;
    const units: [Intl.RelativeTimeFormatUnit, number][] = [
        ['year', 365 * 24 * 3600], ['month', 30 * 24 * 3600], ['week', 7 * 24 * 3600], ['day', 24 * 3600],
        ['hour', 3600], ['minute', 60],
    ];
    for (const [unit, size] of units) {
        if (Math.abs(seconds) >= size) return RELATIVE.format(Math.round(seconds / size), unit);
    }
    return RELATIVE.format(0, 'minute');
}
