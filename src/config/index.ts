import dotenv from 'dotenv';
dotenv.config();

export const config = {
    openaiApiKey: process.env.OPENAI_API_KEY || '',
    openaiBaseUrl: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
    llmModel: process.env.LLM_MODEL || 'gpt-4o-mini',
    dbPath: 'news_monitor.db',
    schedulerIntervalMinutes: 5, // 抓取周期：5分钟
    gdeltQuery: process.env.GDELT_QUERY || '(Iran OR Iranian OR Tehran OR IRGC OR Israel OR Gulf) AND (conflict OR war OR attack OR strike OR missile OR protest OR sanctions)',
    gdeltTimespan: process.env.GDELT_TIMESPAN || '1day',
    gdeltMaxRecords: Number(process.env.GDELT_MAX_RECORDS || 10),
    llmMaxItemsPerRun: Number(process.env.LLM_MAX_ITEMS_PER_RUN || 30),
};

if (!config.openaiApiKey) {
    console.warn('WARNING: OPENAI_API_KEY is missing in .env');
}
