export interface RawArticle {
    source: 'reddit' | 'gdelt' | 'twitter' | 'exa';
    externalId: string;
    title: string;
    content: string;
    url: string;
    publishedAt: Date;
    author?: string;
    contentHash?: string;
}

export interface AnalyzedArticle extends RawArticle {
    id?: number;
    aiScore: number;
    aiCategory: 'S' | 'A' | 'B' | 'C';
    aiSummary: string;
}
