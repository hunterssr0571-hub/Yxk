# Conflict News Monitor（冲突新闻监控与 AI 分析）

一个本地运行的“冲突/地缘政治事件”资讯聚合与 AI 自动摘要系统：后端定时从 **GDELT Events** 与 **Reddit** 拉取最新条目，去重与过滤后交给 LLM 打分/分级/摘要，并通过 SSE 推送到前端列表；当评分较高时触发系统通知。

> 这仓库名字叫 `conflict-news-monitor`，但你旧 README 还在写“Finance + wallstreetbets”…醒醒，你现在盯的是冲突事件，不是炒股群。

## 功能特性

- **多数据源抓取**：GDELT Events + Reddit（并发拉取）
- **定时流水线**：默认每 **5 分钟**运行一次；启动时会先跑一轮
- **去重**：按 `external_id`、URL/标题标准化，以及内容哈希（`sha256(title|content|url)`）去重
- **过滤**：过滤广告/推广、每日讨论串、过短标题；并将内容聚焦到伊朗/中东相关关键词（可按需改代码）
- **AI 分析**：LLM 输出 JSON（`score 0-10`、`S/A/B/C`、一句话中文摘要、可选中文标题翻译）
- **实时更新**：SSE（`/api/events`）推送新增数量，前端无需刷新即可更新
- **系统通知**：当评分 `>= 7`（A/S）时通过 `node-notifier` 弹通知，点击打开原链接
- **前端长列表优化**：虚拟滚动 + 搜索 + 移动端友好 UI

## 快速开始（Windows）

### 1）安装依赖
在项目根目录：
```bash
npm install
```
在前端目录：
```bash
cd client
npm install
```

### 2）配置环境变量（可选，但强烈建议）
复制 `.env.example` 为 `.env`：
```bash
copy .env.example .env
```
至少建议配置：
```env
OPENAI_API_KEY=your_key
OPENAI_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gpt-4o-mini
```

可选项（与实际代码一致）：
```env
# 每轮最多送进 LLM 的条目数（默认 30）
LLM_MAX_ITEMS_PER_RUN=30

# 出口 HTTP 代理（同时用于 Reddit 与 GDELT 请求）
REDDIT_PROXY_HOST=127.0.0.1
REDDIT_PROXY_PORT=7890

# GDELT 拉取参数（可选；未填则使用代码默认值）
GDELT_QUERY=(Iran OR Iranian OR Tehran OR IRGC OR Israel OR Gulf) AND (conflict OR war OR attack OR strike OR missile OR protest OR sanctions)
GDELT_TIMESPAN=1day
GDELT_MAX_RECORDS=10

# EXA_API_KEY 当前不会用到：ExaService 在代码里已禁用
EXA_API_KEY=
```

### 3）启动（前后端一起）
在项目根目录：
```bash
npm run dev
```
也可以双击 `start.bat`。

启动后访问（Vite 默认端口为 5173，如被占用会自动换端口）：
- 前端：`http://localhost:5173`
- 后端：`http://localhost:3003`

前端已通过 Vite 代理把 `/api` 转发到 `http://127.0.0.1:3003`（见 `client/vite.config.ts`）。

## 必看：LLM 配置的“坑”

后端流水线会读取数据库里的 `llm_model`；如果没设置，会直接跳过并打印：`Skipping pipeline: No LLM Model configured.`

正确姿势：启动后在前端右上角打开设置，填写并保存：
- `llm_api_key`
- `llm_base_url`
- `llm_model`

你也可以调用接口写入（见下方 API 概览）。

## 数据源与筛选规则（当前实现）

- **Reddit**：`geopolitics`、`worldnews`、`MiddleEast`、`Iran`、`CombatFootage`（见 `src/services/reddit.ts`）
- **GDELT**：`https://api.gdeltproject.org/api/v2/events/search`（EventList）
- **关键词聚焦**：包含 `iran/iranian/tehran/irgc/persian/israel/gulf` 之一才会进入分析（见 `src/index.ts`）
- **通知阈值**：`aiScore >= 7` 才会弹系统通知（A/S）

## API 概览

- `GET /api/articles?limit=100`：获取最新文章（按 `published_at` 倒序）
- `GET /api/events`：SSE 订阅（有新增时推送 `{ type: "update", newCount }`）
- `POST /api/trigger`：手动触发一次流水线
- `GET /api/settings`：读取 LLM 配置（含回退逻辑）
- `POST /api/settings`：写入配置（支持一次提交多个 key）
- `GET /api/models`：用当前配置拉取可用模型列表
- `DELETE /api/articles` / `POST /api/articles/clear`：清空文章表（不影响 settings）

## 数据存储

- SQLite 文件：`news_monitor.db`
- 表：`articles`、`settings`（见 `src/db/index.ts`）

## 目录结构

```
.
├── src/                     # 后端（Express + TS）
│   ├── index.ts             # 服务入口 + 抓取/分析流水线 + API
│   ├── config/              # 环境变量配置
│   ├── db/                  # SQLite 初始化与 settings 读写
│   └── services/            # Reddit/GDELT/LLM/通知等
├── client/                  # 前端（Vite + React + Tailwind）
│   ├── vite.config.ts       # /api 代理到 3003
│   └── src/App.tsx          # 列表/设置/测试连通性等 UI
└── news_monitor.db          # 运行后生成/更新的数据库文件
```

## 许可证

仓库未提供 `LICENSE` 文件；`package.json` 声明为 `ISC`。
