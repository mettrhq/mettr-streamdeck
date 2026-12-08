/**
 * mettr's widget API (https://mettr.app/docs/widget-api), read with a read
 * token. The server works the numbers out; the keys only draw them.
 */

export type Change = { value: number; baseline: number | null; change: number | null };

export type SiteRow = {
    address: string;
    name: string;
    domains: string[];
    online: number;
    views: Change;
    visitors: number;
    series: number[];
    url: string;
};

export type SitesAnswer = { view: 'sites'; refresh: number; rows: SiteRow[] };

type PanelBase = {
    label: string;
    site: { address: string; name: string; url: string };
    refresh: number;
};

export type NumberAnswer = PanelBase & {
    view: 'number';
    value: number | null;
    baseline: number | null;
    change: number | null;
    unit: string | null;
    series: (number | null)[];
};

export type ListAnswer = PanelBase & {
    view: 'list';
    unit: string | null;
    rows: { label: string; value: number }[];
};

export type ChartAnswer = PanelBase & {
    view: 'chart';
    stacked: boolean;
    buckets: string[];
    series: { label: string; total?: number; values: (number | null)[] }[];
};

export type PanelAnswer = NumberAnswer | ListAnswer | ChartAnswer;

export type Site = { address: string; name: string; domains: string[]; team: string };

export type Panel = { id: string; label: string; kind: string; view: string };

/** Why a read failed, in words short enough for a key. */
export class ApiError extends Error {
    constructor(
        readonly status: number,
        message: string,
    ) {
        super(message);
    }

    static of(status: number): ApiError {
        const words: Record<number, string> = {
            401: 'Token refused',
            404: 'Not found',
            422: 'Not readable',
            429: 'Slow down',
        };
        return new ApiError(status, words[status] ?? `Error ${status}`);
    }
}

export class MettrApi {
    constructor(
        private readonly url: string,
        private readonly token: string,
        private readonly fetcher: typeof fetch = fetch,
    ) {}

    sites(): Promise<{ sites: Site[] }> {
        return this.get('/api/v1/sites');
    }

    panels(site: string): Promise<{ panels: Panel[] }> {
        return this.get(`/api/v1/sites/${path(site)}/panels`);
    }

    panel(site: string, panel: string, period?: string): Promise<PanelAnswer> {
        const query = period ? `?period=${encodeURIComponent(period)}` : '';
        return this.get(`/api/v1/sites/${path(site)}/panels/${encodeURIComponent(panel)}${query}`);
    }

    sitesWidget(sites: string[], period: string): Promise<SitesAnswer> {
        const query = new URLSearchParams({ sites: sites.join(','), period });
        return this.get(`/api/v1/widgets/sites?${query.toString()}`);
    }

    private async get<T>(pathname: string): Promise<T> {
        let response: Response;
        try {
            response = await this.fetcher(`${this.url}${pathname}`, {
                headers: { Authorization: `Bearer ${this.token}`, Accept: 'application/json' },
                signal: AbortSignal.timeout(10_000),
            });
        } catch {
            throw new ApiError(0, 'Offline');
        }
        if (!response.ok) {
            throw ApiError.of(response.status);
        }
        return (await response.json()) as T;
    }
}

/** A site's address keeps its slash; each part is encoded on its own. */
function path(site: string): string {
    return site.split('/').map(encodeURIComponent).join('/');
}
