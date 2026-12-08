/**
 * Numbers short enough for a key: 1.2k, 34k, 1.5M; a duration in ms or s.
 */
export function formatValue(n: number | null | undefined, unit: string | null = null): string {
    if (n === null || n === undefined || Number.isNaN(n)) {
        return '-';
    }
    if (unit === 'ms') {
        return n >= 1000 ? `${trim((n / 1000).toFixed(1))} s` : `${Math.round(n)} ms`;
    }
    const abs = Math.abs(n);
    if (abs >= 1_000_000) {
        return `${trim((n / 1_000_000).toFixed(1))}M`;
    }
    if (abs >= 100_000) {
        return `${Math.round(n / 1000)}k`;
    }
    if (abs >= 1000) {
        return `${trim((n / 1000).toFixed(1))}k`;
    }
    if (abs < 10 && !Number.isInteger(n)) {
        return trim(n.toFixed(1));
    }
    return String(Math.round(n));
}

function trim(value: string): string {
    return value.replace(/\.0$/, '');
}

/** A change in percent: +4%, -12%, ±0%. */
export function formatChange(change: number): string {
    const rounded = Math.round(change);
    const sign = rounded > 0 ? '+' : rounded < 0 ? '-' : '±';
    return `${sign}${Math.abs(rounded)}%`;
}
