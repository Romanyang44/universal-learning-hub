# Universal Learning Hub（本机独立版）

一个跑在自己电脑上的 AI 学习管理应用（Windows 桌面版 + 浏览器 PWA）：管理课程与知识点、做实验、记笔记、间隔复习、AI 出题和答疑。学习数据保存在本地 SQLite（Windows 应用数据目录或浏览器 OPFS 的 SQLite WASM），离线也能完成核心本地流程；AI 使用你自己的 API Key，不需要云端账号。

## 功能

- **Windows 桌面版（Tauri 2）**：原生文件对话框与 SQLite 数据文件，系统凭据管理器保存 API Key，AI 请求走系统 HTTP 绕过 WebView CORS；提供独立 NSIS 安装包，无需 Node / npm / 浏览器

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

### 方式三：Windows 桌面版（Tauri 2）

**运行安装包**（普通用户，无需管理员权限）：执行 `target/release/bundle/nsis/Universal Learning Hub_1.0.0_x64-setup.exe`。安装到 `%LOCALAPPDATA%\Universal Learning Hub`，从开始菜单或安装目录启动；卸载使用安装目录下的 `uninstall.exe` 或系统“应用和功能”。安装包当前未代码签名，Windows SmartScreen 可能提示确认。需要系统已有 Microsoft Edge WebView2 Runtime（Windows 10/11 通常已安装；安装包内置引导器，离线安装需预先装好 Runtime）。

**从源码开发 / 构建**（仅构建时需要 Node 与 Rust；安装后运行不需要）：

```powershell
npm install
npm run desktop:dev     # Vite + Tauri 开发窗口（热更新）
npm run desktop:build   # 构建前端 + release exe + NSIS 安装包
```

- 工具链：Rust 1.97 GNU（`apps/desktop/src-tauri/rust-toolchain.toml` 已固定；本机用 MinGW，无 MSVC/Windows SDK 也可编译）。构建前请确保 `cargo` 与 `%SystemRoot%\System32` 在 `PATH` 中。
- 产物：`target/release/ulh-desktop.exe`（旁边需带 `WebView2Loader.dll`，构建时自动复制）与 `target/release/bundle/nsis/Universal Learning Hub_1.0.0_x64-setup.exe`（约 9.2 MiB）。
- 仓库根 `.cargo/config.toml` 配置了 rsproxy 镜像以便国内网络拉取 crates；如可直连 crates.io 可删除其中 `[source.*]` 两节。
- 桌面版源码位于 `apps/desktop/`，Rust 侧使用 Tauri 2.13、`tauri-plugin-sql` 2.7（SQLite）、`tauri-plugin-http` 2.10、`tauri-plugin-dialog` 2.9、`keyring` 3.6 与 `sqlx` 0.9。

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
# 桌面版 Rust 检查（在 apps/desktop/src-tauri 目录执行；需 Rust 1.97）
# cargo check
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
4. Key 默认只保存在本次会话内存，关闭或刷新后需重新填写；勾选「记住 API Key」后，浏览器版写入浏览器 localStorage，Windows 桌面版写入 Windows 凭据管理器（首次启动会一次性迁移旧 localStorage 中的 Key 并清理）。Key 不写入数据库和项目文件。
5. 支持 DeepSeek、通义千问、Kimi、智谱 GLM、OpenAI、OpenRouter、自定义 OpenAI 兼容接口，以及本机 Ollama（`http://localhost:11434/v1` 或 `http://127.0.0.1:11434/v1`，可不填 Key）。
6. AI 输出为 OpenAI 兼容 SSE 流式；浏览器版通过无状态代理 `POST /api/ai/complete` 与 `POST /api/ai/stream` 调用模型（`/api/ai/test`、`/api/ai/models` 用于检测连接与模型列表）；旧的 `POST /api/tutor/stream` 与非流式 `POST /api/tutor` 保留兼容。Windows 桌面版不经过 Node，由前端经 Tauri HTTP 插件直连模型接口（允许 HTTPS 与 localhost/127.0.0.1，绕过 WebView CORS）。API 错误统一返回 `{ "error": { "code": "...", "message": "..." } }`。
7. 离线时 AI 请求会给出提示，本地课程阅读、笔记、学习进度与复习不受影响。

## 个性化配置

首页称呼与副标题在 `packages/core/profile.ts` 的 `defaultProfile` 中配置（默认 `displayName` 为空，按时间段问候）；需要个人称呼时修改 `displayName` 即可。不要提交真实密钥或敏感个人信息。

## 数据与备份

- **Web 前端实际使用数据**：浏览器 OPFS 中的 SQLite 数据库（`/learning-hub.db`，通过 SQLite WASM worker 读写）；训练数据首次为空时会由前端自动导入示例课程/知识点/实验/学习记录。
- **Windows 桌面版数据**：SQLite 文件位于 `%APPDATA%\com.ulh.learninghub\learning-hub.db`（首次启动自动迁移并导入示例内容）；导入 JSON 或恢复 `.db` 前的自动备份保存在 `%APPDATA%\com.ulh.learninghub\backups\before-import-*.json`；卸载程序不会删除该目录。
- **应用内备份**：左下角（手机右上角）「数据与备份」，Web 与桌面版共用入口：
  - 导出 JSON 备份 / 导入 JSON（Zod 格式校验，失败不破坏现有数据；导入前自动保存当前数据 JSON 备份）
  - 导出 SQLite `.db` 文件 / 恢复 `.db` 文件（恢复前自动保存 JSON 备份）。浏览器版在 OPFS 中操作，桌面版使用系统保存/打开对话框；桌面版恢复仅接受桌面版导出的 `.db`（校验 SQLite 完整性、必需数据表与迁移版本），跨端迁移请使用 JSON
  - 查看浏览器存储占用（仅 Web）、申请持久化存储（仅 Web）、上次导出时间
- **清理风险**：清除浏览器站点数据/浏览器数据会删除 OPFS 中的学习数据；手动删除 `%APPDATA%\com.ulh.learninghub` 会删除桌面版学习数据与备份，请先导出备份。
- **桌面版 WebView 缓存**：`%LOCALAPPDATA%\com.ulh.learninghub` 为 WebView2 运行数据，可由系统重建；清除后不保留登录态/主题等前端设置，但不影响 SQLite 学习数据。
- **服务端兼容层**：`server/` 的 Express 仍保留原有 `/api/*` 服务端 SQLite 接口与 `data/learning-hub.db`（由 `ULH_DATA_DIR` 指定），用于 API 兼容与集成测试；Web 界面不再读写该服务端数据库。服务端种子/备份命令（`npm run seed`）只作用于该兼容层数据库。
- 旧版服务端数据库首次启动仍会被改名为 `data/learning-hub.db.legacy-<时间戳>.bak` 后重建。

## 技术栈

- 前端：React 19 + Vite 8 + TypeScript 5.9 + Tailwind CSS 4 + lucide-react 0.525
- 本地数据：Web 使用 `@sqlite.org/sqlite-wasm` 3.55（Web Worker + 标准 OPFS VFS）；Windows 桌面使用 `tauri-plugin-sql` 2.7（SQLite）+ 共享 `packages/core` 仓储/迁移/种子 SQL 逻辑
- 桌面壳：Tauri 2.13（Rust 1.97）+ `tauri-plugin-http` 2.10 + `tauri-plugin-dialog` 2.9 + `keyring` 3.6 + `sqlx` 0.9；npm workspaces 管理 `apps/desktop`
- 后端：Express 5 + better-sqlite3 13 + 自管 SQL 迁移，`tsx` 直接运行 TypeScript；提供静态资源、PWA 壳、无状态 AI 代理与服务端兼容 API（桌面版运行时不依赖 Node）
- PWA：`public/manifest.webmanifest`、maskable 图标、`public/sw.js` 模板由 Vite 构建插件注入预缓存清单
- 契约与核心：Zod 4 + `packages/core` 纯 TS 核心 + `packages/contracts` 请求/输出校验
- 开发检查：Vitest 5 + ESLint 10 + Prettier 3 + Playwright 1.66
- 单端口 8787 同时托管前端静态资源和 `/api`；需要 COOP/COEP 响应头以启用 OPFS

## 目录结构

```
packages/core/       纯 TS 核心（模型、SRS、判分、统计、Markdown、错误、接口、SSE、共享 SQL 仓储/迁移/种子、服务层、profile）
packages/contracts/  Zod 请求校验与 AI 输出结构契约
apps/desktop/        Tauri 2 Windows 桌面壳（src-tauri Rust、图标、capabilities、tauri.conf.json）
src/                 前端源码（React：views / components / hooks / lib / config / workers/db.worker.ts）
server/              后端源码（Express 路由、AI provider、服务端兼容 API、SQLite 适配器、种子数据）
spikes/sqlite-opfs/  P2 数据引擎 Spike（可复现验证脚本与实测报告）
.cargo/              桌面版 Rust 构建配置（目标目录 `target/`、rsproxy 镜像）
public/              静态资源（manifest、Service Worker 模板、PWA 图标）
data/                服务端兼容层 SQLite 数据文件（已忽略，不入库）
dist/                前端构建产物（含生成的 sw.js，已忽略）
start.bat            Windows 一键启动脚本
```

## 安全说明

- Web 服务默认只监听 `127.0.0.1`，仅本机可访问，没有登录鉴权。Windows 桌面版完全本地运行，不监听网络端口。
- **不要直接暴露到公网**（不要改监听地址、不要做端口映射），否则任何人都能读写你的数据、用你的 Key 调用模型。
- API Key 默认只存在内存，仅在用户勾选记住后，Web 版写入浏览器 localStorage、Windows 桌面版写入 Windows 凭据管理器；项目仓库中不包含任何 Key 或数据库文件。
- 桌面版 capability 采用最小权限：SQL 仅允许加载/查询/执行本应用迁移，文件对话框仅允许打开/保存，HTTP 仅允许 HTTPS 与 localhost/127.0.0.1，CSP 限制脚本与连接来源；自定义 Rust 命令会校验恢复数据库的完整性、表结构与当前库覆盖保护。桌面版仍应仅运行本仓库构建/可信来源的安装包；安装包未签名，下载后请核对来源。
- 手机在同一 Wi-Fi 下访问需要改监听地址并自担风险；确有需要请自行增加鉴权。

## License

[MIT License](LICENSE) © 2026 Romanyang44
