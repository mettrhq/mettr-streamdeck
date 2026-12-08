/**
 * What the plugin keeps. The address and the read token are global settings
 * (kept by Stream Deck on this computer, never in a profile someone
 * exports); a key keeps only which site and panel it shows.
 */

export const DEFAULT_URL = 'https://mettr.app';

/** The ranges the widget API takes (docs: Widget API, Ranges). */
export const PERIODS = ['30m', '1h', '6h', '12h', '24h', '7d', '14d', '30d', '90d'] as const;

export type Period = (typeof PERIODS)[number];

export type GlobalSettings = {
    url?: string;
    token?: string;
};

export type SiteSettings = {
    /** The site's address in mettr ("acme/docs") or a domain. */
    site?: string;
    period?: Period;
};

export type PanelSettings = {
    site?: string;
    /** The panel's id, as GET /api/v1/sites/{site}/panels lists it. */
    panel?: string;
    /** None: the panel's own range. */
    period?: Period;
};

function text(value: unknown): string | undefined {
    return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

function period(value: unknown): Period | undefined {
    return PERIODS.find((p) => p === value);
}

/** The address without a trailing slash, https only (a token never goes over plain http). */
export function readGlobal(value: unknown): { url: string; token: string | undefined } {
    const settings = (value ?? {}) as Record<string, unknown>;
    const url = (text(settings.url) ?? DEFAULT_URL).replace(/\/+$/, '');

    return {
        url: /^https:\/\//.test(url) ? url : DEFAULT_URL,
        token: text(settings.token),
    };
}

export function readSite(value: unknown): { site: string | undefined; period: Period } {
    const settings = (value ?? {}) as Record<string, unknown>;

    return { site: text(settings.site), period: period(settings.period) ?? '24h' };
}

export function readPanel(value: unknown): {
    site: string | undefined;
    panel: string | undefined;
    period: Period | undefined;
} {
    const settings = (value ?? {}) as Record<string, unknown>;

    return { site: text(settings.site), panel: text(settings.panel), period: period(settings.period) };
}
