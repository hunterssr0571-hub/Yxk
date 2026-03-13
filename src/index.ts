import express from 'express';
import cors from 'cors';
import { initDb, getDb, getSetting, setSetting, clearArticles } from './db';
import { config } from './config';
import { RedditService } from './services/reddit';
import { GdeltService } from './services/gdelt';
import { LlmService } from './services/llm';
import { NotificationService } from './services/notification';
import { AnalyzedArticle, RawArticle } from './types';
import schedule from 'node-schedule';
import OpenAI from 'openai';
import crypto from 'crypto';

const app = express();
const port = 3003;

app.use(cors());
app.use(express.json());

const db = getDb();
const reddit = new RedditService();
const gdelt = new GdeltService();
const llm = new LlmService();
const notifier = new NotificationService();

// --- SSE Setup ---
let clients: express.Response[] = [];

function broadcastUpdate(newCount: number) {
    console.log(`Broadcasting update to ${clients.length} clients...`);
    const payload = JSON.stringify({ type: 'update', newCount });
    clients.forEach(client => client.write(`data: ${payload}\n\n`));
}

// --- Database Helpers (Article Specific) ---

function normalizeUrl(url: string | undefined | null): string {
    if (!url) return '';
    try {
        const parsed = new URL(url);
        // Normalize protocol to https
        parsed.protocol = 'https:';
        // Normalize hostname: remove www., m., amp., mobile.
        parsed.hostname = parsed.hostname.replace(/^(www\.|m\.|amp\.|mobile\.)/, '');
        // Remove common query tracking parameters
        const searchParams = parsed.searchParams;
        const toDelete: string[] = [];
        searchParams.forEach((_, key) => {
            if (key.match(/^(utm_|source|ref|fbclid|gclid)/i)) {
                toDelete.push(key);
            }
        });
        toDelete.forEach(key => searchParams.delete(key));

        // Remove trailing slash
        let res = parsed.toString();
        if (res.endsWith('/')) res = res.slice(0, -1);
        return res;
    } catch {
        return url || '';
    }
}

function normalizeTitle(title: string | undefined | null): string {
    if (!title) return '';
    return title
        .toLowerCase()
        .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, "") // Remove punctuation
        .replace(/\s{2,}/g, " ") // Collapse multiple spaces
        .trim();
}

function normalizeContent(content: string | undefined | null): string {
    if (!content) return '';
    return content
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
}

function articleExists(externalId: string, url: string, title: string, contentHash: string): boolean {
    const normUrl = normalizeUrl(url);
    const normTitle = normalizeTitle(title);

    // Check by externalId first (fastest)
    const idStmt = db.prepare('SELECT 1 FROM articles WHERE external_id = ?');
    if (idStmt.get(externalId)) return true;

    // Check by content hash (strong de-dup for crosspost/near-duplicates)
    const hashStmt = db.prepare('SELECT 1 FROM articles WHERE content_hash = ?');
    if (contentHash && hashStmt.get(contentHash)) return true;

    // Then check all articles for URL or Title matches
    // Note: In a larger DB we might store normalized_url and normalized_title columns for efficiency
    const articles = db.prepare('SELECT url, title FROM articles').all() as { url: string, title: string }[];

    for (const art of articles) {
        if (normalizeUrl(art.url) === normUrl) return true;
        if (normalizeTitle(art.title) === normTitle) return true;
    }

    return false;
}

function saveArticle(article: AnalyzedArticle) {
    const stmt = db.prepare(`
    INSERT OR IGNORE INTO articles (source, external_id, title, content, url, author, published_at, content_hash, ai_score, ai_category, ai_summary)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
    stmt.run(
        article.source,
        article.externalId,
        article.title,
        article.content,
        article.url,
        article.author,
        article.publishedAt.toISOString(),
        article.contentHash,
        article.aiScore,
        article.aiCategory,
        article.aiSummary
    );
}

function getRecentArticles(limit: number = 50): AnalyzedArticle[] {
    const stmt = db.prepare('SELECT * FROM articles ORDER BY published_at DESC LIMIT ?');
    const rows = stmt.all(limit) as any[];
    return rows.map(row => ({
        id: row.id,
        source: row.source,
        externalId: row.external_id,
        title: row.title,
        content: row.content,
        url: row.url,
        publishedAt: new Date(row.published_at),
        author: row.author,
        aiScore: row.ai_score,
        aiCategory: row.ai_category,
        aiSummary: row.ai_summary
    }));
}

// --- Logic ---

let isPipelineRunning = false;

async function runPipeline() {
    if (isPipelineRunning) {
        console.log('Pipeline already running, skip this trigger.');
        return;
    }
    isPipelineRunning = true;
    console.log(`\n[${new Date().toISOString()}] Starting Pipeline...`);

    try {
        // 使用GDELT Events + Reddit 数据源
        let allArticles: RawArticle[] = [];
        try {
            const [gdeltArticles, redditArticles] = await Promise.all([
                gdelt.fetchLatest({
                    query: config.gdeltQuery,
                    maxRecords: config.gdeltMaxRecords,
                    timespan: config.gdeltTimespan
                }),
                reddit.fetchLatest(20)
            ]);
            allArticles = [...gdeltArticles, ...redditArticles];
        } catch (error) {
            console.error('Data Fetch Failed:', error);
        }
        console.log(`Fetched ${allArticles.length} items.`);

        // Get current model from DB only (force user configuration)
        const currentModel = getSetting('llm_model');

        if (!currentModel) {
            console.log('Skipping pipeline: No LLM Model configured.');
            return;
        }

        console.log(`Using Model: ${currentModel}`);

        let newCount = 0;
        const processedUrls = new Set<string>();
        const processedTitles = new Set<string>();
        const processedContentHashes = new Set<string>();

        const maxItems = config.llmMaxItemsPerRun;
        const limitedArticles = allArticles.slice(0, maxItems);
        if (allArticles.length > maxItems) {
            console.log(`Limiting LLM processing to ${maxItems} items (total ${allArticles.length}).`);
        }

        for (const article of limitedArticles) {
            const normUrl = normalizeUrl(article.url);
            const normTitle = normalizeTitle(article.title);
            const normContent = normalizeContent(article.content);
            const contentHash = crypto
                .createHash('sha256')
                .update(`${normTitle}|${normContent}|${normUrl}`)
                .digest('hex');

            // 1. Batch-level de-duplication (prevent duplicates within the same fetch)
            if (processedUrls.has(normUrl) || processedTitles.has(normTitle) || processedContentHashes.has(contentHash)) {
                console.log(`Skipping batch internal duplicate: ${article.title}`);
                continue;
            }

            // 2. Database-level de-duplication (check against history)
            if (articleExists(article.externalId, article.url, article.title, contentHash)) {
                console.log(`Skipping already processed: ${article.title}`);
                continue;
            }

            // Mark as processed for batch de-dupe
            processedUrls.add(normUrl);
            processedTitles.add(normTitle);
            processedContentHashes.add(contentHash);

            // 过滤低质量、广告和每日讨论类型内容，并聚焦伊朗局势
            const adKeywords = ['Note', 'Create image', '无', 'Untitled', 'sponsored', 'advertisement', 'promo', 'discount', 'sale', 'buy now', 'limited time', 'click here', 'subscribe', 'giveaway', 'free money', 'crypto airdrop'];
            const dailyDiscussionKeywords = ['daily discussion', 'daily thread', 'daily general', 'weekend discussion', 'weekly discussion', 'megathread', 'daily chat', '每日讨论', '每日话题'];
            const iranKeywords = ['iran', 'iranian', 'tehran', 'irgc', 'persian', 'israel', 'gulf'];
            const isAd = adKeywords.some(kw => article.title.toLowerCase().includes(kw.toLowerCase()) || article.content.toLowerCase().includes(kw.toLowerCase()));
            const isDailyDiscussion = dailyDiscussionKeywords.some(kw => article.title.toLowerCase().includes(kw.toLowerCase()));
            const isIranRelated = iranKeywords.some(kw => article.title.toLowerCase().includes(kw) || article.content.toLowerCase().includes(kw));
            if (article.title.length < 10 || isAd || isDailyDiscussion || !isIranRelated) {
                console.log(`Skipping irrelevant/low-quality article: ${article.title}`);
                continue;
            }

            console.log(`Analyzing: ${article.title}`);
            const analysis = await llm.analyzeContent(article.title, article.content, currentModel);

            // 不再跳过C级文章，所有评分都推送
            const analyzedArticle: AnalyzedArticle = {
                ...article,
                title: analysis.title_zh || article.title, // Use translated title if available
                contentHash,
                aiScore: analysis.score,
                aiCategory: analysis.category,
                aiSummary: analysis.summary
            };

            saveArticle(analyzedArticle);
            newCount++;

            if (analyzedArticle.aiScore >= 7) {
                const prefix = analyzedArticle.aiCategory === 'S' ? '🚨 [S-Tier] ' : '📢 [A-Tier] ';
                notifier.send(`${prefix}${analyzedArticle.title}`, analyzedArticle.aiSummary, analyzedArticle.url);
            }
        }

        if (newCount > 0) {
            broadcastUpdate(newCount);
        }
        console.log(`Pipeline finished. ${newCount} new articles processed.`);
    } catch (error) {
        console.error('Pipeline Error:', error);
    } finally {
        isPipelineRunning = false;
    }
}

// --- API Endpoints ---

app.get('/api/articles', (req, res) => {
    try {
        const limit = Number(req.query.limit || 100);
        const articles = getRecentArticles(limit);
        res.json(articles);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch articles' });
    }
});

app.get('/api/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    clients.push(res);
    console.log(`Client connected to SSE. Total clients: ${clients.length}`);

    req.on('close', () => {
        clients = clients.filter(client => client !== res);
        console.log(`Client disconnected from SSE. Total clients: ${clients.length}`);
    });
});

app.delete('/api/articles', (req, res) => {
    try {
        clearArticles();
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: 'Failed to clear articles' });
    }
});

app.post('/api/articles/clear', (req, res) => {
    try {
        clearArticles();
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: 'Failed to clear articles' });
    }
});

app.get('/api/models', async (req, res) => {
    try {
        const models = await llm.listModels();
        res.json(models);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch models' });
    }
});

app.get('/api/settings', (req, res) => {
    try {
        const settings = {
            llm_provider: getSetting('llm_provider') || 'OpenAI',
            llm_api_key: getSetting('llm_api_key') || getSetting('openai_api_key') || getSetting('deepseekApiKey') || config.openaiApiKey || '',
            llm_base_url: getSetting('llm_base_url') || getSetting('openai_base_url') || getSetting('deepseekBaseUrl') || config.openaiBaseUrl || '',
            llm_model: getSetting('llm_model') || getSetting('deepseekModel') || config.llmModel || '',
        };
        console.log('GET /api/settings (with fallbacks):', settings);
        res.json(settings);
    } catch (error) {
        console.error('Failed to get settings:', error);
        res.status(500).json({ error: 'Failed to fetch settings' });
    }
});

app.post('/api/settings', (req, res) => {
    try {
        const body = req.body;
        // Accept multiple keys
        for (const [key, value] of Object.entries(body)) {
            if (typeof value === 'string') {
                setSetting(key, value);
            }
        }
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: 'Failed to update settings' });
    }
});

app.post('/api/test-connection', async (req, res) => {
    const { apiKey, baseUrl, model } = req.body;

    if (!apiKey || !baseUrl) {
        res.status(400).json({ error: 'Missing API Key or Base URL' });
        return;
    }

    try {
        const defaultHeaders = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Origin': 'http://localhost:5173'
        };

        // Instantiate a temporary client with provided credentials
        const client = new OpenAI({
            apiKey,
            baseURL: baseUrl,
            defaultHeaders
        });

        // 1. Test Listing Models (Basic Connectivity)
        let response;
        let finalBaseUrl = baseUrl;

        try {
            response = await client.models.list();
        } catch (initialError) {
            // If initial fails, try appending /v1 if not present
            if (!baseUrl.endsWith('/v1')) {
                const v1BaseUrl = baseUrl.endsWith('/') ? `${baseUrl}v1` : `${baseUrl}/v1`;
                console.log(`Initial connection failed, retrying with appended /v1: ${v1BaseUrl}`);
                const v1Client = new OpenAI({
                    apiKey,
                    baseURL: v1BaseUrl,
                    defaultHeaders
                });
                response = await v1Client.models.list();
                finalBaseUrl = v1BaseUrl;
            } else {
                throw initialError;
            }
        }

        let availableModels = response.data.map((m: any) => m.id);

        // Even if no error, if models are empty and we didn't try v1 yet, try it
        if (availableModels.length === 0 && !baseUrl.endsWith('/v1') && finalBaseUrl === baseUrl) {
            const v1BaseUrl = baseUrl.endsWith('/') ? `${baseUrl}v1` : `${baseUrl}/v1`;
            console.log(`Initial auth success but 0 models, retrying with appended /v1: ${v1BaseUrl}`);
            try {
                const v1Client = new OpenAI({
                    apiKey,
                    baseURL: v1BaseUrl,
                    defaultHeaders
                });
                const v1Response = await v1Client.models.list();
                if (v1Response.data.length > 0) {
                    availableModels = v1Response.data.map((m: any) => m.id);
                    finalBaseUrl = v1BaseUrl;
                }
            } catch (e) {
                // Ignore error on retry, stick to original empty result
                console.log('Retry with /v1 failed, returning original empty result.');
            }
        }

        const isCorrection = finalBaseUrl !== baseUrl;
        const msgSuffix = isCorrection ? ' (已自动修正 API 地址)' : '';

        // 2. Test Inference (if model provided)
        if (model) {
            // Re-instantiate client if URL changed
            const activeClient = isCorrection ? new OpenAI({ apiKey, baseURL: finalBaseUrl, defaultHeaders }) : client;

            const completion = await activeClient.chat.completions.create({
                model,
                messages: [{ role: 'user', content: 'Say "仙途本-连通测试-OK" exactly.' }],
                max_tokens: 20,
            });
            const reply = completion.choices[0]?.message?.content || '';

            if (reply.includes('仙途本-连通测试-OK')) {
                res.json({ success: true, message: `连接成功！模型响应正常${msgSuffix}。`, models: availableModels, fixedBaseUrl: isCorrection ? finalBaseUrl : undefined });
            } else {
                res.json({ success: true, warning: `连接成功，但模型回复不符合预期: ${reply}${msgSuffix}`, models: availableModels, fixedBaseUrl: isCorrection ? finalBaseUrl : undefined });
            }
        } else {
            res.json({ success: true, message: `连接成功！(未指定模型，仅验证了网络连接)${msgSuffix}`, models: availableModels, fixedBaseUrl: isCorrection ? finalBaseUrl : undefined });
        }

    } catch (error: any) {
        console.error('Test Connection Failed:', error);
        res.status(500).json({ error: error.message || 'Connection failed' });
    }
});

app.post('/api/trigger', async (req, res) => {
    runPipeline().catch(console.error);
    res.json({ message: 'Pipeline triggered' });
});

// --- Start ---

async function main() {
    initDb(); // Ensure tables (including settings) exist

    // Start Scheduler
    schedule.scheduleJob(`*/${config.schedulerIntervalMinutes} * * * *`, () => {
        runPipeline().catch(err => console.error('Job failed:', err));
    });
    console.log(`Scheduler started (Every ${config.schedulerIntervalMinutes} mins).`);

    // Start Server
    app.listen(port, () => {
        console.log(`Server running at http://localhost:${port}`);
        // Run once on startup
        runPipeline();
    });
}

main().catch(console.error);
