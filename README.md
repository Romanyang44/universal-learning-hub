# Universal Learning Hub（本机独立版）

一个跑在自己电脑上的 AI 学习管理 PWA：管理课程与知识点、做实验、记笔记、间隔复习、AI 出题和答疑。学习数据保存在浏览器 OPFS 的本地 SQLite（SQLite WASM），离线也能完成核心本地流程；AI 使用你自己的 API Key，不需要云端账号。

## 功能

- **学习首页**：学习统计、今日任务、本周统计、待复习、课程进度、最近记录、学习目标
- **课程中心**：搜索 / 分类 / 增删改 / 归档，支持 AI 生成课程大纲
- **课程详情**：学习路线、实验、错题
- **知识点**：AI 生成并缓存讲解、标记完成、存入知识库、提交回答给 AI 导师点评
- **实验中心**：九段式实验（目标 / 原理 / 步骤 / 命令 / 预期结果 / 常见错误 / 排障 / 总结）、命令复制、安全守则、AI 生成实验
- **知识库**：Markdown 编辑与预览、标签、收藏、搜索
- **复习与测试**：间隔重复（1→3→7→15→30→60 天）、AI 出题判分、错题本
- **AI 导师**：结合课程上下文对话，流式输出可随时停止，回复标注所用模型
- **界面**：深色 / 浅色切换并记住选择，桌面侧栏 + 手机底栏；hash 路由支持刷新与返回
- **PWA 与离线**：manifest / 图标 / Service Worker 缓存应用壳（含 WASM 与 worker）；更新提示、安装入口、离线提示；无网络时课程阅读、笔记、进度、复习等本地功能可用
- **数据与备份**：应用内导出 / 导入 JSON（Zod 校验、事务写入、导入前自动备份）、导出 / 恢复 SQLite 文件、存储配额与持久化申请、导出提醒

## 快速开始

### 方式一：一键脚本（Windows）

1. 安装 [Node.js](https://nodejs.org) 24 LTS 或更高版本（项目 `engines.node >= 24`，`.nvmrc` 固定 24）。
2. 克隆或下载本仓库。
3. 双击 `start.bat`：首次会自动安装依赖、构建前端，然后启动并打开浏览器。
4. 访问 http://127.0.0.1:8787 ，关闭命令行窗口即停止服务。

### 方式二：手动命令

```bash
git clone https://github.com/Romanyang44/universal-learning-hub.git
cd universal-learning-hub
npm install
npm run build
npm start
```

打开 http://127.0.0.1:8787 。

### 开发模式

```bash
npm start        # 后端 + 已构建前端，端口 8787
npm run dev      # Vite 开发服务器，端口 5173，/api 代理到 8787（需同时运行 npm start 提供 AI 代理）
```

> 生产模式（`npm start`）与 `vite dev/preview` 都会发送 `Cross-Origin-Opener-Policy: same-origin` 与 `Cross-Origin-Embedder-Policy: require-corp`，这是浏览器启用 OPFS 同步访问句柄（SQLite WASM 标准 `opfs` VFS）的必要条件。

### 检查与测试

```bash
npm run typecheck      # TypeScript 类型检查
npm run lint           # ESLint
npm run format:check   # Prettier 格式检查（npm run format 自动格式化）
npm test               # Vitest 单元 / 数据库 / API 集成测试（使用临时数据库）
npm run test:coverage  # 生成测试覆盖率报告
npm run build          # 构建前端
npm run test:e2e       # Playwright 冒烟测试
```

- 测试使用独立的临时数据库目录，不会触碰 `data/learning-hub.db`，也不访问网络（AI 调用为桩）。流式 e2e 使用测试内启动的本机 mock 上游，并覆盖 PWA 离线本地流程、数据备份/恢复与移动端视口。
- `npm run test:e2e` 默认复用本机已安装的 Google Chrome；未安装时执行 `npx playwright install chromium`，或在 CI 中自动安装并缓存。
- 测试覆盖高风险逻辑（SRS、判分、统计、迁移、备份恢复、AI 异常、流式与中止）与核心流程冒烟，不追求全项目覆盖率。
- `spikes/sqlite-opfs/` 保留 P2 数据引擎 Spike 的独立验证脚本（不在主测试套件内，运行方式见其 README）。

## 配置 AI（AI 功能需要）

AI 导师、生成讲解、出题、生成大纲都调用你自己配置的模型接口：

1. 打开应用，点击左下角（手机在右上角）的模型按钮。
2. 选择服务商，填入 API Key。DeepSeek 已预填地址 `https://api.deepseek.com` 和模型 `deepseek-v4-flash`。
3. 点「测试连接」确认可用，再点「保存」。
4. Key 默认只保存在本次会话内存，关闭或刷新页面后需重新填写；勾选「记住 API Key」才会写入浏览器 localStorage。Key 不写入数据库和项目文件。
5. 支持 DeepSeek、通义千问、Kimi、智谱 GLM、OpenAI、OpenRouter、自定义 OpenAI 兼容接口，以及本机 Ollama（`http://localhost:11434/v1`，可不填 Key）。
6. AI 输出为 OpenAI 兼容 SSE 流式；Web 前端通过无状态代理 `POST /api/ai/complete` 与 `POST /api/ai/stream` 调用模型（`/api/ai/test`、`/api/ai/models` 用于检测连接与模型列表）；旧的 `POST /api/tutor/stream` 与非流式 `POST /api/tutor` 保留兼容。API 错误统一返回 `{ "error": { "code": "...", "message": "..." } }`。
7. 离线时 AI 请求会给出提示，本地课程阅读、笔记、学习进度与复习不受影响。

## 个性化配置

首页称呼与副标题在 `packages/core/profile.ts` 的 `defaultProfile` 中配置（默认 `displayName` 为空，按时间段问候）；需要个人称呼时修改 `displayName` 即可。不要提交真实密钥或敏感个人信息。

## 数据与备份

- **Web 前端实际使用数据**：浏览器 OPFS 中的 SQLite 数据库（`/learning-hub.db`，通过 SQLite WASM worker 读写）；训练数据首次为空时会由前端自动导入示例课程/知识点/实验/学习记录。
- **应用内备份**：左下角（手机右上角）「数据与备份」：
  - 导出 JSON 备份 / 导入 JSON（Zod 格式校验，失败不破坏现有数据；导入前自动在 OPFS `backups/` 保存当前数据 JSON 备份）
  - 导出 SQLite `.db` 文件 / 恢复 `.db` 文件（恢复前自动保存 JSON 备份）
  - 查看浏览器存储占用、申请持久化存储、上次导出时间
- **清理风险**：清除浏览器站点数据/浏览器数据会删除 OPFS 中的学习数据，请先导出备份。
- **服务端兼容层**：`server/` 的 Express 仍保留原有 `/api/*` 服务端 SQLite 接口与 `data/learning-hub.db`（由 `ULH_DATA_DIR` 指定），用于 API 兼容与集成测试；Web 界面不再读写该服务端数据库。服务端种子/备份命令（`npm run seed`）只作用于该兼容层数据库。
- 旧版服务端数据库首次启动仍会被改名为 `data/learning-hub.db.legacy-<时间戳>.bak` 后重建。

## 技术栈

- 前端：React 19 + Vite 8 + TypeScript 5.9 + Tailwind CSS 4 + lucide-react 0.525
- 本地数据：`@sqlite.org/sqlite-wasm` 3.55（Web Worker + 标准 OPFS VFS）+ 共享 `packages/core` 仓储/迁移/种子 SQL 逻辑
- 后端：Express 5 + better-sqlite3 13 + 自管 SQL 迁移，`tsx` 直接运行 TypeScript；提供静态资源、PWA 壳、无状态 AI 代理与服务端兼容 API
- PWA：`public/manifest.webmanifest`、maskable 图标、`public/sw.js` 模板由 Vite 构建插件注入预缓存清单
- 契约与核心：Zod 4 + `packages/core` 纯 TS 核心 + `packages/contracts` 请求/输出校验
- 开发检查：Vitest 5 + ESLint 10 + Prettier 3 + Playwright 1.66
- 单端口 8787 同时托管前端静态资源和 `/api`；需要 COOP/COEP 响应头以启用 OPFS

## 目录结构

```
packages/core/       纯 TS 核心（模型、SRS、判分、统计、Markdown、错误、接口、SSE、共享 SQL 仓储/迁移/种子、服务层、profile）
packages/contracts/  Zod 请求校验与 AI 输出结构契约
src/                 前端源码（React：views / components / hooks / lib / config / workers/db.worker.ts）
server/              后端源码（Express 路由、AI provider、服务端兼容 API、SQLite 适配器、种子数据）
spikes/sqlite-opfs/  P2 数据引擎 Spike（可复现验证脚本与实测报告）
public/              静态资源（manifest、Service Worker 模板、PWA 图标）
data/                服务端兼容层 SQLite 数据文件（已忽略，不入库）
dist/                前端构建产物（含生成的 sw.js，已忽略）
start.bat            Windows 一键启动脚本
```

## 安全说明

- 服务默认只监听 `127.0.0.1`，仅本机可访问，没有登录鉴权。
- **不要直接暴露到公网**（不要改监听地址、不要做端口映射），否则任何人都能读写你的数据、用你的 Key 调用模型。
- API Key 默认只存在内存，仅在用户勾选记住后写入浏览器 localStorage；项目仓库中不包含任何 Key 或数据库文件。
- 手机在同一 Wi-Fi 下访问需要改监听地址并自担风险；确有需要请自行增加鉴权。

## License

[MIT License](LICENSE) © 2026 Romanyang44
