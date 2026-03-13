import axios from 'axios';
import { RawArticle } from '../types';

export interface GdeltConfig {
    query: string;
    maxRecords: number;
    timespan: string;
}

export class GdeltService {
    async fetchLatest(config: GdeltConfig): Promise<RawArticle[]> {
        const { query, maxRecords, timespan } = config;
        const url = 'https://api.gdeltproject.org/api/v2/events/search';

        try {
            const proxyConfig = process.env.REDDIT_PROXY_HOST ? {
                proxy: {
                    host: process.env.REDDIT_PROXY_HOST,
                    port: parseInt(process.env.REDDIT_PROXY_PORT || '7890'),
                    protocol: 'http'
                }
            } : {};
            const response = await this.fetchWithRetry(url, {
                params: {
                    query,
                    mode: 'EventList',
                    format: 'json',
                    maxrecords: maxRecords,
                    timespan
                },
                ...proxyConfig,
                timeout: 20000
            }, 2, 800);

            const events = response.data?.events || [];

            return events
                .map((event: any) => {
                    const publishedAt = event.SQLDATE ? this.parseSqlDate(event.SQLDATE) : new Date();
                    const actor1 = event.Actor1Name || 'Unknown';
                    const actor2 = event.Actor2Name ? ` vs ${event.Actor2Name}` : '';
                    const title = `${actor1}${actor2} - ${event.EventRootCode || event.EventCode || 'Event'}`;
                    const url = event.SOURCEURL || '';

                    if (!url) return null;

                    return {
                        source: 'gdelt',
                        externalId: String(event.GlobalEventID || event.SOURCEURL),
                        title,
                        content: `EventRootCode: ${event.EventRootCode || ''}; EventCode: ${event.EventCode || ''}; QuadClass: ${event.QuadClass || ''}; Goldstein: ${event.GoldsteinScale || ''}; Tone: ${event.AvgTone || ''}`,
                        url,
                        publishedAt,
                        author: event.Actor1Name || ''
                    } as RawArticle;
                })
                .filter(Boolean) as RawArticle[];
        } catch (error) {
            console.error('GDELT Fetch Failed:', error instanceof Error ? error.message : String(error));
            return [];
        }
    }

    private async fetchWithRetry(url: string, options: any, retries: number, delayMs: number): Promise<any> {
        try {
            return await axios.get(url, options);
        } catch (error) {
            if (retries <= 0) throw error;
            await new Promise(resolve => setTimeout(resolve, delayMs));
            return this.fetchWithRetry(url, options, retries - 1, delayMs * 2);
        }
    }

    private parseSqlDate(sqlDate: string): Date {
        const normalized = String(sqlDate).trim();
        if (normalized.length !== 8) return new Date();
        const year = Number(normalized.slice(0, 4));
        const month = Number(normalized.slice(4, 6)) - 1;
        const day = Number(normalized.slice(6, 8));
        return new Date(Date.UTC(year, month, day));
    }
}
