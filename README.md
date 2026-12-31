# Universal Learning Hub（本机独立版）

一个跑在自己电脑上的 AI 学习管理 Web 应用：管理课程与知识点、做实验、记笔记、间隔复习、AI 出题和答疑。数据存在本地 SQLite，AI 使用你自己的 API Key，不需要云端账号。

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
npm run dev      # Vite 开发服务器，端口 5173，/api 代理到 8787
```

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

- 测试使用独立的临时数据库目录，不会触碰 `data/learning-hub.db`，也不访问网络（AI 调用为桩）。流式 e2e 使用测试内启动的本机 mock 上游。
- `npm run test:e2e` 默认复用本机已安装的 Google Chrome；未安装时执行 `npx playwright install chromium`，或在 CI 中自动安装并缓存。
- 测试覆盖高风险逻辑（SRS、判分、统计、迁移、备份恢复、AI 异常、流式与中止）与核心流程冒烟，不追求全项目覆盖率。

## 配置 AI（AI 功能需要）

AI 导师、生成讲解、出题、生成大纲都调用你自己配置的模型接口：

1. 打开应用，点击左下角（手机在右上角）的模型按钮。
2. 选择服务商，填入 API Key。DeepSeek 已预填地址 `https://api.deepseek.com` 和模型 `deepseek-v4-flash`。
3. 点「测试连接」确认可用，再点「保存」。
4. Key 默认只保存在本次会话内存，关闭或刷新页面后需重新填写；勾选「记住 API Key」才会写入浏览器 localStorage。Key 不写入数据库和项目文件。
5. 支持 DeepSeek、通义千问、Kimi、智谱 GLM、OpenAI、OpenRouter、自定义 OpenAI 兼容接口，以及本机 Ollama（`http://localhost:11434/v1`，可不填 Key）。
6. AI 输出为 OpenAI 兼容 SSE 流式；可通过 `POST /api/tutor/stream` 使用，非流式 `POST /api/tutor` 保留兼容。API 错误统一返回 `{ "error": { "code": "...", "message": "..." } }`。

## 个性化配置

首页称呼与副标题在 `packages/core/profile.ts` 的 `defaultProfile` 中配置（默认 `displayName` 为空，按时间段问候）；需要个人称呼时修改 `displayName` 即可。不要提交真实密钥或敏感个人信息。

## 数据与备份

- 数据文件：`data/learning-hub.db`（SQLite 单文件，WAL 模式）。
- 可通过环境变量 `ULH_DATA_DIR` 指定数据目录。
- **备份**：停止服务后复制 `data` 目录；恢复时把 `learning-hub.db` 放回 `data/`。
- 首次启动且数据库为空时，会自动导入一份示例学习数据（课程 / 阶段 / 知识点 / 实验 / 学习记录）；已有数据不会被覆盖。
- 旧版数据库首次启动会被改名为 `data/learning-hub.db.legacy-<时间戳>.bak` 备份，再按新结构重建。
- 通过 `/api/import` 导入 JSON 前会自动备份当前数据库到 `data/backups/`。
- 手动核对各表数据量：`npm run seed`。
- **重置**：停止服务 → 删除 `data/learning-hub.db`（含 `-wal` / `-shm` 文件）→ 重新启动。学习进度会清空，慎用。

## 技术栈

- 前端：React 19 + Vite 8 + TypeScript 5.9 + Tailwind CSS 4 + lucide-react 0.525
- 后端：Express 5 + better-sqlite3 13 + 自管 SQL 迁移，`tsx` 直接运行 TypeScript
- 契约与核心：Zod 4 + `packages/core` 纯 TS 核心 + `packages/contracts` 请求/输出校验
- 开发检查：Vitest 5 + ESLint 10 + Prettier 3 + Playwright 1.66
- 单端口 8787 同时托管前端静态资源和 `/api`

## 目录结构

```
packages/core/       纯 TS 核心（模型、SRS、判分、统计、Markdown、错误、接口、SSE、profile）
packages/contracts/  Zod 请求校验与 AI 输出结构契约
src/                 前端源码（React：views / components / hooks / lib / config）
server/              后端源码（Express 路由、服务层、仓储、数据库、AI provider、种子数据）
data/                SQLite 数据文件（已忽略，不入库）
public/              静态资源
dist/                前端构建产物（已忽略）
start.bat            Windows 一键启动脚本
```

## 安全说明

- 服务默认只监听 `127.0.0.1`，仅本机可访问，没有登录鉴权。
- **不要直接暴露到公网**（不要改监听地址、不要做端口映射），否则任何人都能读写你的数据、用你的 Key 调用模型。
- API Key 默认只存在内存，仅在用户勾选记住后写入浏览器 localStorage；项目仓库中不包含任何 Key 或数据库文件。
- 手机在同一 Wi-Fi 下访问需要改监听地址并自担风险；确有需要请自行增加鉴权。

## License

[MIT License](LICENSE) © 2026 Romanyang44
