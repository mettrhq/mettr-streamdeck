/**
 * What the property inspector asks the plugin, which holds the token and
 * reads mettr for it: the sites the token reads, and a site's panels.
 * Answered as { event, items } or { event, error }.
 */
import { ApiError, MettrApi } from './api.js';
import { readGlobal } from './settings.js';

export type Item = { value: string; label: string };

export type Reply = { event: string; items: Item[] } | { event: string; error: string };

export async function answerInspector(payload: unknown, global: unknown, fetcher?: typeof fetch): Promise<Reply | null> {
    const message = (payload ?? {}) as Record<string, unknown>;
    const event = message.event;
    if (event !== 'sites' && event !== 'panels') {
        return null;
    }

    const { url, token } = readGlobal(global);
    if (token === undefined) {
        return { event, error: 'Set a read token first' };
    }
    const api = new MettrApi(url, token, fetcher);

    try {
        if (event === 'sites') {
            const { sites } = await api.sites();
            return {
                event,
                items: sites.map((site) => ({ value: site.address, label: `${site.name} (${site.domains[0] ?? site.address})` })),
            };
        }

        const site = typeof message.site === 'string' ? message.site : '';
        if (site === '') {
            return { event, items: [] };
        }
        const { panels } = await api.panels(site);
        return { event, items: panels.map((panel) => ({ value: panel.id, label: panel.label })) };
    } catch (error) {
        return { event, error: error instanceof ApiError ? error.message : 'Failed' };
    }
}
