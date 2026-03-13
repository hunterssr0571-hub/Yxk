import OpenAI from 'openai';
import { config } from '../config';
import { getSetting } from '../db';

export class LlmService {

    // Helper to get a fresh client based on current settings
    private getClient(): OpenAI {
        // DB settings take precedence over .env config
        const apiKey = getSetting('llm_api_key') || getSetting('openai_api_key') || config.openaiApiKey;
        const baseURL = getSetting('llm_base_url') || getSetting('openai_base_url') || config.openaiBaseUrl;

        return new OpenAI({
            apiKey: apiKey,
            baseURL: baseURL,
            defaultHeaders: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Origin': 'http://localhost:3000'
            }
        });
    }

    async listModels(): Promise<string[]> {
        try {
            const client = this.getClient();
            const response = await client.models.list();
            return response.data.map((m: any) => m.id);
        } catch (error) {
            console.error('Failed to fetch models:', error);
            throw error; // Propagate error for UI handling
        }
    }

    async analyzeContent(title: string, content: string, modelOverride?: string): Promise<{ title_zh?: string; score: number; category: 'S' | 'A' | 'B' | 'C'; summary: string }> {
        // 地缘政治冲突事件评分Prompt
        const prompt = `分析这条地缘政治冲突事件并仅返回JSON:

标题: ${title}
内容: ${content.slice(0, 800)}

评分标准 (0-10):
- 9-10 (S): 战争爆发/重大升级/跨境冲突/重大人员伤亡/关键设施被袭
- 7-8 (A): 军事行动升级/重要地区冲突加剧/重大制裁或国际干预
- 4-6 (B): 局部冲突/边境摩擦/军演/外交对抗升级
- 0-3 (C): 评论、舆情或无实质事件

JSON格式:
{
  "score": <数字>,
  "title_zh": "<中文标题翻译>",
  "category": "S|A|B|C",
  "summary": "<一句话中文摘要>"
}`;

        try {
            const client = this.getClient();
            const currentModel = modelOverride || getSetting('llm_model') || config.llmModel;

            const completion = await client.chat.completions.create({
                model: currentModel,
                messages: [{ role: 'user', content: prompt }], // Changed to 'user' role
                temperature: 0.1,
                max_tokens: 500, // Explicitly set max_tokens
            });

            // Log FULL response to debug empty content issue
            console.log('Full LLM Response:', JSON.stringify(completion, null, 2));

            let content = completion.choices[0].message.content || '{}';

            // Log raw content for debugging
            console.log(`[LLM Raw Output]: ${content.slice(0, 500)}`); // Log first 500 chars

            // Attempt to extract JSON object using regex (handles <think> blocks, markdown, etc.)
            // Find the first '{' and the last '}'
            const jsonMatch = content.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                content = jsonMatch[0];
            } else {
                console.warn('[LLM Warning] No JSON object found in response.');
            }

            let result;
            try {
                result = JSON.parse(content);
            } catch (e) {
                console.error("JSON Parse Error. Cleaned content:", content);
                result = {};
            }

            return {
                title_zh: result.title_zh,
                score: result.score || 0,
                category: result.category || 'C',
                summary: result.summary || '无法分析',
            };
        } catch (error: any) {
            console.error('LLM Analysis failed details:', error.response?.data || error.message || error);
            // Don't throw here to avoid crashing the pipeline, just return default low score.
            return { score: 0, category: 'C', summary: '无法分析' };
        }
    }
}
