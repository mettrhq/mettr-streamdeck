/**
 * Keys drawn as SVG, 144 by 144 (a key's size at 2x; Stream Deck scales
 * it to each device). Dark ground, white numbers, green up and red down,
 * as mettr's dark theme draws them.
 */
import type { ChartAnswer, ListAnswer, NumberAnswer, PanelAnswer, SiteRow } from './api.js';
import { formatChange, formatValue } from './format.js';

const SIZE = 144;
const PAD = 12;
const FONT = '-apple-system, BlinkMacSystemFont, Segoe UI, Helvetica, Arial, sans-serif';

const COLORS = {
    ground: '#0a0a0a',
    text: '#ffffff',
    muted: '#8e8e93',
    up: '#30d158',
    down: '#ff453a',
    accent: '#0a84ff',
    tint: 'rgba(10,132,255,0.3)',
};

const STACK = ['#0a84ff', '#30d158', '#ffd60a', '#ff9f0a', '#bf5af2', '#64d2ff'];

export function escape(text: string): string {
    return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Cut to fit, with an ellipsis. */
export function clip(text: string, max: number): string {
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** An SVG as setImage takes it. */
export function dataUrl(svg: string): string {
    return `data:image/svg+xml;charset=utf8,${encodeURIComponent(svg)}`;
}

function key(body: string): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}"><rect width="${SIZE}" height="${SIZE}" fill="${COLORS.ground}"/>${body}</svg>`;
}

function label(x: number, y: number, text: string, size: number, color: string, weight = 400, anchor = 'start'): string {
    return `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${color}" text-anchor="${anchor}">${escape(text)}</text>`;
}

/** Larger type for a shorter number, so 7 and 12.4k both fill the key. */
function bigSize(text: string): number {
    return text.length <= 3 ? 52 : text.length <= 5 ? 42 : 32;
}

function changeColor(change: number | null, stale: boolean): string {
    if (stale) {
        return COLORS.muted;
    }
    return change !== null && change < 0 ? COLORS.down : COLORS.up;
}

/**
 * A line over a faint fill along the key's foot; nulls (a share with
 * nobody to read) are left out.
 */
export function sparkline(values: (number | null)[], color: string, top: number, height: number): string {
    const points = values.flatMap((v, i) => (v === null ? [] : [[i, v] as const]));
    if (points.length < 2) {
        return '';
    }
    const max = Math.max(...points.map(([, v]) => v), 1);
    const bottom = top + height;
    const x = (i: number) => ((i / (values.length - 1)) * SIZE).toFixed(1);
    const y = (v: number) => (bottom - (v / max) * height).toFixed(1);
    const line = points.map(([i, v]) => `${x(i)},${y(v)}`).join(' ');
    const first = points[0]![0];
    const last = points[points.length - 1]![0];

    return (
        `<polygon points="${x(first)},${bottom} ${line} ${x(last)},${bottom}" fill="${color}" fill-opacity="0.18"/>` +
        `<polyline points="${line}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/>`
    );
}

/** A site: its name, who is online now large, the range's views and their change. */
export function siteKey(row: SiteRow, stale = false): string {
    const change = row.views.change;
    const color = changeColor(change, stale);
    const online = formatValue(row.online);
    const views = `${formatValue(row.views.value)} views`;

    return key(
        label(PAD, 26, clip(row.name, 13), 17, COLORS.muted, 600) +
            `<circle cx="${PAD + 6}" cy="58" r="6" fill="${stale ? COLORS.muted : COLORS.up}"/>` +
            label(PAD + 20, 74, online, bigSize(online) - 6, stale ? COLORS.muted : COLORS.text, 700) +
            label(PAD, 100, views, 16, COLORS.text) +
            (change === null ? '' : label(SIZE - PAD, 100, formatChange(change), 16, color, 600, 'end')) +
            sparkline(row.series, color, 110, 30),
    );
}

function numberKey(answer: NumberAnswer, stale: boolean): string {
    const color = changeColor(answer.change, stale);
    const value = formatValue(answer.value, answer.unit);

    return key(
        label(PAD, 26, clip(answer.label, 13), 17, COLORS.muted, 600) +
            label(PAD, 78, value, bigSize(value), stale ? COLORS.muted : COLORS.text, 700) +
            (answer.change === null ? '' : label(PAD, 102, formatChange(answer.change), 17, color, 600)) +
            sparkline(answer.series, color, 110, 30),
    );
}

/** The first three rows, each value on the right over its share tinted behind it. */
function listKey(answer: ListAnswer, stale: boolean): string {
    const rows = answer.rows.slice(0, 3);
    const max = Math.max(...rows.map((row) => row.value), 1);
    const body = rows
        .map((row, i) => {
            const y = 40 + i * 33;
            const width = ((SIZE - 2 * PAD) * row.value) / max;
            return (
                `<rect x="${PAD}" y="${y}" width="${width.toFixed(1)}" height="28" rx="5" fill="${stale ? 'rgba(142,142,147,0.3)' : COLORS.tint}"/>` +
                label(PAD + 5, y + 19, clip(row.label, 9), 14, COLORS.text) +
                label(SIZE - PAD - 4, y + 19, formatValue(row.value, answer.unit), 14, COLORS.text, 600, 'end')
            );
        })
        .join('');

    return key(label(PAD, 26, clip(answer.label, 13), 17, COLORS.muted, 600) + (body || label(PAD, 80, 'Nothing yet', 15, COLORS.muted)));
}

/** Bars a bucket: a stacked chart's parts one over another under its total, else the first series. */
function chartKey(answer: ChartAnswer, stale: boolean): string {
    const series = answer.stacked ? answer.series : answer.series.slice(0, 1);
    const heights = answer.buckets.map((_, b) => series.reduce((sum, s) => sum + (s.values[b] ?? 0), 0));
    const max = Math.max(...heights, 1);
    const top = answer.stacked ? 70 : 44;
    const height = SIZE - PAD - top;
    const slot = SIZE / Math.max(1, answer.buckets.length);
    const gap = slot > 4 ? 1 : 0;

    let bars = '';
    answer.buckets.forEach((_, b) => {
        let y = SIZE - PAD;
        series.forEach((s, index) => {
            const h = ((s.values[b] ?? 0) / max) * height;
            if (h <= 0) {
                return;
            }
            y -= h;
            const fill = stale ? COLORS.muted : answer.stacked ? STACK[index % STACK.length] : COLORS.accent;
            bars += `<rect x="${(b * slot).toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(1, slot - gap).toFixed(1)}" height="${h.toFixed(1)}" fill="${fill}"/>`;
        });
    });

    const total = answer.stacked ? formatValue(answer.series.reduce((sum, s) => sum + (s.total ?? 0), 0)) : '';

    return key(
        label(PAD, 26, clip(answer.label, 13), 17, COLORS.muted, 600) +
            (total === '' ? '' : label(PAD, 60, total, 30, stale ? COLORS.muted : COLORS.text, 700)) +
            bars,
    );
}

export function panelKey(answer: PanelAnswer, stale = false): string {
    switch (answer.view) {
        case 'number':
            return numberKey(answer, stale);
        case 'list':
            return listKey(answer, stale);
        case 'chart':
            return chartKey(answer, stale);
    }
}

/** A key with something to say instead of numbers: what to set up, or why it failed. */
export function messageKey(title: string, message: string): string {
    const words = message.split(' ');
    const lines: string[] = [];
    for (const word of words) {
        const last = lines[lines.length - 1];
        if (last !== undefined && `${last} ${word}`.length <= 12) {
            lines[lines.length - 1] = `${last} ${word}`;
        } else {
            lines.push(word);
        }
    }

    return key(
        label(PAD, 26, clip(title, 13), 17, COLORS.muted, 600) +
            lines
                .slice(0, 3)
                .map((line, i) => label(PAD, 70 + i * 22, line, 18, COLORS.text, 600))
                .join(''),
    );
}
