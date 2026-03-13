// ExaService已禁用，只使用Reddit数据源
// 保留文件以备将来可能重新启用

import { RawArticle } from '../types';

export class ExaService {
    async fetchLatest(_query: string = '', _lookbackMinutes: number = 15): Promise<RawArticle[]> {
        console.log('ExaService is disabled, returning empty array.');
        return [];
    }
}
