import axios from 'axios';
import { RawArticle } from '../types';

// 地缘政治与冲突相关subreddit
const SUBREDDITS = ['geopolitics', 'worldnews', 'MiddleEast', 'Iran', 'CombatFootage'];

export class RedditService {
    async fetchLatest(limit: number = 10): Promise<RawArticle[]> {
        const allArticles: RawArticle[] = [];

        for (const sub of SUBREDDITS) {
            try {
                console.log(`Fetching Reddit: r/${sub}...`);
                const proxyConfig = process.env.REDDIT_PROXY_HOST ? {
                    proxy: {
                        host: process.env.REDDIT_PROXY_HOST,
                        port: parseInt(process.env.REDDIT_PROXY_PORT || '7890'),
                        protocol: 'http'
                    }
                } : {};

                const response = await axios.get(`https://old.reddit.com/r/${sub}/new.json?limit=${limit}`, {
                    headers: {
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                        'Accept': 'application/json, text/plain, */*',
                        'Accept-Language': 'en-US,en;q=0.9',
                        'Accept-Encoding': 'gzip, deflate, br',
                        'Referer': `https://old.reddit.com/r/${sub}/`,
                        'DNT': '1',
                        'Connection': 'keep-alive',
                        'Sec-Ch-Ua': '"Not_A Brand";v="8", "Chromium";v="120", "Google Chrome";v="120"',
                        'Sec-Ch-Ua-Mobile': '?0',
                        'Sec-Ch-Ua-Platform': '"Windows"',
                        'Sec-Fetch-Dest': 'empty',
                        'Sec-Fetch-Mode': 'cors',
                        'Sec-Fetch-Site': 'same-origin',
                        'X-Requested-With': 'XMLHttpRequest'
                    },
                    ...proxyConfig,
                    timeout: 20000
                });

                const children = response.data?.data?.children || [];

                const articles: RawArticle[] = children.map((child: any) => {
                    const data = child.data;
                    return {
                        source: 'reddit',
                        externalId: data.id,
                        title: data.title,
                        content: data.selftext || data.url, // If no selftext, use URL as content hint
                        url: `https://www.reddit.com${data.permalink}`,
                        publishedAt: new Date(data.created_utc * 1000),
                        author: data.author
                    };
                });

                allArticles.push(...articles);
            } catch (error) {
                console.error(`Error fetching r/${sub}:`, error instanceof Error ? error.message : String(error));
            }
        }

        return allArticles;
    }
}
