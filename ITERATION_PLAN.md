# Universal Learning Hub 迭代计划（正式技术路线图）

> 版本：v2.1（2026-12-31 修订，替代 v2.0；整体路线图自此冻结）
> 状态图例：`[ ]` 待办 · `[~]` 进行中 · `[x]` 完成 · `[!]` 已决策
> 本文档是长期开发的正式技术依据。每个阶段完成后更新勾选状态与决策日志；未经确认不进入下一阶段。
>
> **当前状态：v2.1 路线图已冻结；P0（A/B/C/D）、P1、P2 与 P3 已完成；P4 尚未开始，等待确认后启动。**

## 0. 开发纪律

1. 先读实际代码再改；使用独立分支；每项任务可测试、可回滚、可审查。
2. 不推倒重写、不一次性改大量无关文件、不删除现有正常功能、不盲目更换技术栈。
3. 不提前引入微服务、Kubernetes、复杂插件/Agent 框架、向量数据库。
4. 不修改全局 Node.js/开发环境；数据库测试只用临时库；不擅自删除数据库或种子课程。
5. 不输出真实 API Key；不把密钥写入日志、错误信息、测试报告或前端构建产物。
6. 不经确认不重写 Git 历史、不推送远程、不创建 Release、不发布安装包。
7. 不通过跳过测试掩盖错误；未验证的功能不标记完成。
8. 破坏性操作（删库、重置、批量删文件、改历史）先暂停并征求确认。
9. 每个重要技术决策记录原因与取舍（见第 16 节决策日志）。
10. 每次依赖主要升级独立验证并记录；禁止无分析执行 `npm audit fix --force`。

## 1. 现状快照（2026-12-31 审查）

### 1.1 代码与功能

- 前端：`src/App.tsx` 单文件（约 434 行）包含全部视图与逻辑，手写视图状态无路由，大量 `type Any = any`；主题与模型设置（含 API Key）存 `localStorage`；自写 Markdown 渲染器（先 `esc` 再替换，无链接语法）。
- 后端：`server/index.ts` 单文件（约 156 行）混写路由、业务与原始 SQL；`server/ai.ts` 为 OpenAI 兼容调用（非流式，120s 超时，JSON 模式失败自动降级）；`server/db.ts` 直接使用 `better-sqlite3`，`CREATE TABLE IF NOT EXISTS` 建表，固定 ID 种子数据；`server/seed-data.ts` + `server/lesson176.md` 保存现有课程/阶段/知识点/实验内容（5 门课、29 阶段、182 知识点、11 实验等）。
- 数据：`data/learning-hub.db`（SQLite WAL，运行时生成，仓库仅 `.gitkeep`）；表 `courses, stages, lessons, labs, notes, mistakes, quiz_attempts, tutor_messages, tasks, goals, activity`。全部整数主键、硬删除、无外键、除 `notes` 外无 `updated_at`、无 migration 版本表。
- 测试：无。CI：仅 `npm ci` + `typecheck` + `build`（Node 22，无显式 permissions）。
- 交付：Vite 构建 `dist/`，Express 单端口 8787 托管页面与 `/api`；`start.bat` 每次启动重建前端。

### 1.2 已确认的前提

- **目前没有真实个人学习记录，也没有需要迁移的历史用户数据。** 数据库可在确认后按新结构重建，不需要旧结构兼容层；但必须保留现有课程、知识点、实验和教学内容，保留全部正常业务功能。
- 保留现有 AI 模型接入能力（OpenAI 兼容协议、BYOK、DeepSeek/通义/Kimi/GLM/OpenAI/OpenRouter/Ollama 预设）。

### 1.3 安全扫描（只读、脱敏）

- Git 历史按常见模式（`sk-*`、`ghp_*`、私钥头等）扫描：**未发现真实密钥**；工作区无 `.env`；`.gitignore` 覆盖 `node_modules/`、`dist/`、`data/*.db*`。
- API Key 只由用户输入并存浏览器 `localStorage`，随请求体发往本机服务，不落库；服务端无请求日志。
- 个人信息：`README.md`、`server/seed-data.ts`、`src/App.tsx` 含个人称呼和学习记录文案，且已进入 Git 历史。可清理当前内容；历史改写需单独确认。
- `npm audit --omit=dev`：`drizzle-orm@0.44.7 < 0.45.2` 存在 high 级漏洞 GHSA-gpj5-g38j-94v9（标识符转义 SQL 注入）。项目实际未使用 Drizzle 查询，**处置：移除依赖**。
- CI 未声明 `permissions`；Actions 未固定 SHA。建议最小权限 `contents: read`。

### 1.4 技术栈现状与审查结果

当前安装版本经 `node_modules/*/package.json` 核实；最新稳定版经 `registry.npmjs.org` 核实；Node 版本经 `nodejs.org/dist/index.json` 核实（2026-12-31）。未做任何升级实测。

| 技术 | 项目当前 | 最新稳定 | 维护状态/约束 | 推荐使用 | 动作 | 收益 / 成本 / 风险 | 阶段 | 参考来源 |
|---|---|---|---|---|---|---|---|---|
| React | 19.3.1（声明 ^19.1.0） | 19.3.1 | 活跃 | 19.3.x | 保留 | 已是当前版；零成本 | — | npm registry |
| TypeScript | 5.9.3（声明 ^5.8.3） | 7.1.2 | 活跃；typescript-eslint 8.79 peer `<6.1.0` | 5.9.x | 保留，暂不升 7 | TS 7 与现有 lint 工具链冲突；等生态支持 | 后续评估 | npm registry + typescript-eslint peerDependencies |
| Tailwind CSS | 4.3.5 | 4.3.5 | 活跃 | 4.3.x | 保留 | 零成本 | — | npm registry |
| `@tailwindcss/vite` | 4.3.5 | 4.3.5 | 活跃 | 4.3.x | 随 Vite 升级验证 | 低风险 | P0-D | npm registry |
| Vite | 6.4.6 | 8.4.6 | 活跃（6 为 previous） | 8.4.x | 升级 | 收益：支持周期/构建性能；成本：配置与插件验证；风险：中低 | P0-D（测试就绪后） | npm registry |
| `@vitejs/plugin-react` | 4.7.0 | 6.4.0 | 活跃 | 6.4.x | 随 Vite 升级 | 需与 Vite 8 配套 | P0-D | npm registry |
| Node.js | 本机 24.24.0；CI 22 | 26.15.1 LTS（Lithium）；24.24.0 LTS（Krypton） | 24、26 均为 LTS | **24 LTS** | 固定 `.nvmrc`/`engines`；CI 改 24 | 满足 Capacitor 9 CLI（≥24）、Vitest 5、better-sqlite3 13；本机已匹配；26 过新避风险 | P0-D | nodejs.org/dist |
| Express | 4.22.3 | 5.3.0（latest-4 4.22.3 仍在维护） | 活跃 | 5.3.0 | 升级 | 收益：官方主线、异步错误处理；成本：通配路由等小改动；风险：低 | P0-D | npm registry |
| Hono | 未使用 | 5.0.7 | 活跃（Node ≥22.12） | 不引入 | 保留 Express | 现有本地/自托管 Node 场景收益有限，迁移成本不划算；有边缘/多运行时需求再评估 | 后续评估 | npm registry |
| better-sqlite3 | 11.10.0 | 13.2.0 | 活跃（需 Node ≥22） | 13.2.0 | 升级 | 修复 Node 24 无预编译包安装失败；需回归数据库/备份测试 | P0-D | npm registry |
| Drizzle ORM | 0.44.7 | 0.45.4 | 活跃，但本项目未实际使用 | 移除 | 删依赖、`schema.ts`、未使用的 `db` 导出 | 消除 high 漏洞与双份 schema；成本极低；SQL 迁移为唯一事实源 | P0-D | npm audit + 代码检索 |
| Zod | 未引入 | 4.6.7 | 活跃 | 4.6.x | 引入 | 统一 API/导入校验与契约类型；新增小依赖 | P1 | npm registry |
| Vitest | 无 | 5.1.2 | 活跃（Node ^22.12\|^24\|>=26） | 5.1.x | 引入 | 单测/集成测试；Node 24 满足 | P0-C | npm registry |
| Playwright | 无 | 1.66.1 | 活跃 | 1.66.x | P0 后期引入 | UI 核心流程冒烟；浏览器体积大，CI 需缓存 | P0-C | npm registry |
| ESLint | 无 | 10.17.0 | 活跃（Node ≥24 等） | 10.x + typescript-eslint 8.79 | 引入 | 静态检查；与 TS 5.9 兼容 | P0-C | npm registry |
| Tauri | 未使用 | api 2.13.0 / cli 2.13.1 / plugin-sql 2.7.0 / plugin-stronghold 2.4.0 | 活跃 | Tauri 2 最新稳定 | P3 引入 | 原生 Windows 安装包；需 Rust 工具链/签名成本 | P3 | npm registry |
| Capacitor | 未使用 | core/cli 9.2.1；community sqlite 9.0.0；secure-storage 0.15.0 | 活跃（CLI 需 Node ≥24） | Capacitor 9 | P4 引入 | Android 生态成熟；安全存储为社区插件需验证 | P4 | npm registry |
| npm workspaces | 未使用 | npm 11 内置 | 稳定 | 多端时引入 | P3 迁移 | 避免过早 monorepo 化 | P3 | 计划原则 |
| GitHub Actions | 已有 CI（Node 22） | — | — | 扩展现有 | 加 lint/test、最小权限、后续打包工作流 | 成本低 | P0-C 起 | 仓库文件 |

其他依赖：`lucide-react` 当前 0.525.0、最新 1.98.0，属大版本跳变且无迫切需求，**P0 不动**，后续单独立项评估；`tsx` 4.23.18 保留；`@types/node` 随后续 Node 推荐版本对齐。不引入 UI 组件库、状态管理库、插件框架。

## 2. 长期定位与非目标

定位：现代化、本地优先、AI 驱动、轻量化、可长期维护（3–5 年）的跨平台个人学习软件。平台顺序：Web/PWA → Windows（Tauri 2）→ Android（Capacitor）→ 可选云同步；AI 不绑定任何单一供应商，不依赖 Muse。

核心原则：Local-first、Offline-first、Privacy-first、Model Agnostic、BYOK、Type-safe、Cross-platform、Modular、Data Ownership、Maintainability。

非目标（当前）：微服务、Kubernetes、企业权限、强制账号/云同步、动态插件系统、默认 Agent 框架、向量数据库、为不存在的历史数据做复杂迁移、为流行度重写项目。云同步与插件/RAG 等在真实需求出现前只做接口预留。

## 3. 最终目标架构

统一 React UI + 共享纯 TypeScript 核心 + 平台适配器：

```
apps/web (PWA) ─┐
apps/desktop (Tauri 2) ─┼─► packages/contracts（DTO + zod + 错误码）
apps/mobile (Capacitor) ─┘            │
                                      ▼
                        packages/core（纯 TS，零 DOM/Node/平台依赖）
                        领域模型 / SRS / 判分 / 统计 / Markdown / 业务服务
                        接口：Repository(async) · AiProvider · KeyStore · SyncEngine
                                      │
        ┌─────────────────────────────┼─────────────────────────────┐
        ▼                             ▼                             ▼
 sqlite-node 适配器            sqlite-client 适配器             http-sync 适配器
 (better-sqlite3, 仅服务端)     (Tauri SQL / Capacitor SQLite /   (仅未来云同步)
                                 Web: SQLite WASM+OPFS，Spike 未通过
                                 才回退 IndexedDB)
        │                             │                             │
  本地 SQLite 文件              本地 SQLite（Web 待 P2 Spike）  apps/server (Express 5)
                                                             可选自托管：同步/账号 API + AI 代理

AI：core 定义 AiProvider { chat, stream?, listModels, test }（P1 最小接口）
    默认 openai-compatible 实现；保留现有模型接入能力；
    模型能力声明、Token 统计等增强延后至 P6 或明确需求时单独立项
    KeyStore：web 默认不长期明文保存（可选“记住”才写 localStorage）；
              Windows 系统凭据/Stronghold；Android Keystore 安全存储；云同步永不同步 Key
    桌面/移动端发 AI 请求使用原生 HTTP 适配（绕过 WebView CORS）
```

模块边界：
- **Core**：领域模型、SRS 间隔算法、判分、统计、Markdown 渲染、纯函数工具。不依赖 Node/浏览器/平台 API。
- **Services**：编排 repository 与 AI，处理事务边界与业务规则。
- **Repository**：统一异步数据访问接口；实现可为 SQLite（Node/客户端）或 Web 引擎（SQLite WASM+OPFS，Spike 未通过才回退 IndexedDB）；核心业务不绑定具体驱动。
- **Contracts**：DTO、zod 校验、错误码；前后端/端内共享。
- **AIProvider**：统一对话接口（P1 范围：chat、流式、取消、超时、基础错误处理，保留现有模型接入）；智能重试、完整能力声明、Token 统计、高级上下文管理、多模型分配延后至 P6 或按需立项。
- **KeyStore**：密钥读写接口；不落库、不参与同步、不进日志。
- **Platform Adapters**：文件/备份、HTTP、安全存储、平台生命周期等薄适配。
- **SyncEngine**：仅接口预留，P5 按真实需求实现。

## 4. 目标目录规划（多端时再迁移）

```
universal-learning-hub/
├── apps/
│   ├── web/          # 原 src/ → React PWA
│   ├── server/       # 原 server/ → Express 5 路由 + 适配器入口
│   ├── desktop/      # Tauri 2（P3）
│   └── mobile/       # Capacitor 9（P4）
├── packages/
│   ├── core/         # 领域/服务/接口/纯逻辑
│   ├── contracts/    # 类型 + zod + 错误码
│   └── sqlite/       # 迁移 SQL + 适配器实现
├── tests/            # 跨包测试夹具与集成测试
├── docs/             # 决策记录、发布说明
├── scripts/          # 备份、迁移、发布辅助脚本
├── .github/workflows/
├── package.json / package-lock.json
├── README.md / CHANGELOG.md / CONTRIBUTING.md / SECURITY.md / LICENSE
└── ITERATION_PLAN.md
```

约束：P1 先在现有目录内分层并用 re-export 渐进迁移，不提前建空模块；P3 真正进入多端时再切 npm workspaces。

## 5. P0：安全、工程基础与技术现代化

进入条件：无。退出条件：`typecheck`、`lint`、`test`、`build` 全绿，漏洞清零，备份恢复可验证，现有课程内容完整。按 A→B→C→D 顺序，D 必须在 C 的测试网就绪后进行。

### P0-A 安全检查

- [x] 完整密钥/凭据扫描（工作区 + Git 历史），仅输出脱敏路径与风险等级；复核 `.gitignore` 与环境变量使用。
- [x] 复核 Markdown 渲染 XSS：保持“先转义后替换”；为 `renderMd` 写恶意输入测试；未来加链接时必须校验协议（仅 http/https/mailto），禁止 `javascript:`。
- [x] 复核 AI 代理安全：`validateBaseUrl` 现允许任意 https 目标（本机 BYOK 可接受）；若服务端对外部署，加目标限制、超时、响应大小上限、限流，防止 SSRF/滥用；错误信息不回显 Key。
- [x] 处理个人信息：将首页称呼/副标题与 `TUTOR_SYSTEM` 个人身份改为 profile 配置；清理 `seed-data.ts` 中个人记录文案为通用示例（保留课程/知识点/实验内容）。Git 历史改写与否由用户单独确认，默认不改（2026-12-31 已确认并完成改写）。
- [x] GitHub Actions：增加 `permissions: contents: read`；评估 Actions 固定 SHA；确保 CI 不注入秘密。
- [x] Web 端 Key 策略：默认仅内存/会话保存，用户勾选“记住”才写 `localStorage`；明确提示风险。
- [x] 检查日志与错误：确认无 Key/Token 输出；服务端错误日志规范。

验收：扫描报告脱敏且无 high 级未处置项；针对 XSS/密钥泄露路径的测试存在并通过；无新增秘密进入 Git。

### P0-B 数据库基础

前提：没有真实用户学习记录，允许按新结构重建数据库；必须保留现有课程、知识点、实验和教学内容；保留业务功能。

- [x] 设计 v1 schema：保留 `INTEGER` 主键（rowid 性能）+ 新增 `uid TEXT NOT NULL UNIQUE`（UUIDv7）、`created_at`、`updated_at`、`deleted_at`、`rev`；开启 `PRAGMA foreign_keys=ON`；外键 `ON DELETE CASCADE`；表间引用统一。
- [x] 索引：`course_id`/`stage_id`/`next_review_at`/`updated_at` 及常用查询列；`mistakes.lesson_id`、`tasks.due_date` 纳入使用或从 schema 移除（决策记录）。
- [x] 数据清理策略：P0 仍可物理删除（同步未启用前）或直接采用软删除；二选一并在决策日志记录；查询默认过滤 `deleted_at IS NULL`。
- [x] 版本管理：`schema_migrations` 表 + 顺序 SQL 迁移文件；或 `PRAGMA user_version`；迁移函数可重复执行/幂等。
- [x] 种子流程：确定性初始化（必填字段/外键顺序/事务），`lesson176.md`、`seed-data.ts` 内容完整导入；`npm run seed` 可重复执行且不产生重复数据。
- [x] 备份/恢复：使用 better-sqlite3 在线 `backup()` API（WAL 安全）；应用内导出/导入 JSON；校验备份可恢复（自动化测试：备份 → 改库 → 恢复 → 行数与内容一致）。
- [x] 测试统一使用临时数据库目录（`ULH_DATA_DIR` 指向临时目录），不触碰真实 `data/learning-hub.db`。
- [x] 预留同步字段但不实现同步功能。

验收：新库由迁移脚本从零构建成功；种子数据行数与内容核对通过；备份恢复测试通过；`PRAGMA integrity_check` 通过。

### P0-C 测试与工程质量

- [x] 引入 Vitest 5（Node 24 满足）；配置测试环境与临时库夹具。
- [x] 单元测试重点：SRS 复习算法（四档评分/步进/时间计算）、判分逻辑、学习统计（本周/待复习/完成率）、`extractJson`、`renderMd`（含 XSS）。
- [x] API 集成测试：建课（含大纲失败分支）→ 加阶段/知识点 → 完成 → 复习评分 → 出题/提交 → 错题 → 删除课程级联；AI 调用用桩替代，覆盖异常/超时/无效 JSON。
- [x] 数据库测试：迁移从零初始化、种子幂等、备份恢复、外键与事务。
- [x] 引入 ESLint 10 + typescript-eslint 8.79（TypeScript 保持 5.9.x）+ Prettier 格式规范；补齐 `lint`、`format:check`、`test` 脚本。
- [x] Playwright 核心流程冒烟：启动、加载首页、建课、打开知识点、复习入口、主题切换、模型设置弹窗；CI 缓存浏览器。
- [x] CI 更新：Node 24、`npm ci`、`typecheck`、`lint`、`test`、`build`；后续加 Windows/Android 构建任务。
- [x] 覆盖率策略：不追求全项目 70%；SRS/判分/统计/迁移/备份/事务等高风险逻辑充分覆盖，普通 UI 用冒烟测试。

验收：所有脚本在本地与 CI 通过；测试可并行/隔离，不依赖真实数据库与网络；失败用例可复现。

### P0-D 技术栈升级（先有测试，再分批升级）

原则：一次一个主要升级，独立提交、独立验证、记录结果；不使用预发布版本。

- [x] 固定项目运行时：`.nvmrc` = 24、`engines.node` = `>=24`；CI 改 Node 24；不修改全局环境。
- [x] 移除 `drizzle-orm` 依赖、`server/schema.ts` 与未使用的 `db` 导出；确认无引用；`npm audit --omit=dev` 清零。
- [x] 升级 `better-sqlite3` 11.10 → 13.2.0；验证 Node 24 安装、WAL、backup、迁移测试。
- [x] 升级 Express 4.22 → 5.3.0：处理通配路由（`app.get('*')` 改为 Express 5 语法）、错误处理与中间件差异；回归 API 集成测试。
- [x] 升级 Vite 6.4 → 8.4.6、`@vitejs/plugin-react` 4.7 → 6.4、`@tailwindcss/vite` 4.3.5；验证 dev/build/预览；记录配置变更。
- [x] 统一 npm scripts；确认 `package-lock.json` 与声明一致；README 更新环境要求。
- [x] 暂不升级：TypeScript 7（等 typescript-eslint 支持）、`lucide-react` 1.x（单独立项）；Hono 不引入。

验收：升级后 `typecheck`/`lint`/`test`/`build` 全绿；应用手工冒烟正常；每一项升级有提交记录与原因；可逐项回滚。

## 6. P1：核心架构分层 + AI 系统完善

进入条件：P0 退出。目标：现有目录内完成分层，不迁 monorepo。

- [x] 抽离纯 TS 核心到 `packages/core`（或先行目录后迁包）：models、srs、quiz、stats、markdown、errors、services。
- [x] 定义异步 `Repository` 接口（现有 SQL 搬入 `sqlite-node` 实现）；定义 `AiProvider`、`KeyStore` 接口；用 re-export 保持旧导入路径。
- [x] `packages/contracts`：DTO + zod 4 校验 + 统一错误码（`NOT_FOUND/VALIDATION/CONFLICT/AI_UPSTREAM/...`）；服务端与前端共享；补齐缺失校验（quiz 提交、courseId、labs 等）。
- [x] 拆分 `server/index.ts`：路由/中间件/校验 → 服务 → 仓储；提取配置（端口、数据目录）；统一错误响应 `{ error: { code, message } }`。
- [x] 拆分 `src/App.tsx` 为 views/components/hooks/lib API 客户端；引入 hash 路由（刷新、Android 返回键）；逐步替换 `any` 为契约类型。
- [x] `server/ai.ts` 重构为 openai-compatible provider；保留 JSON 模式失败降级。
- [x] P1 AI 范围仅限：统一 `AiProvider` 接口；保留现有模型接入能力（DeepSeek/通义/Kimi/GLM/OpenAI/OpenRouter/Ollama/自定义 Base URL，OpenAI 兼容协议、JSON 模式降级）；SSE 流式输出；停止生成（AbortController）；基础超时与统一错误提示；跨平台流式传输的小规模技术验证（Web/桌面/移动原生 HTTP 适配可行性）。
- [x] 已确认延后（P6 或明确需求时单独立项，P1 不建复杂抽象）：智能重试策略、完整模型能力声明、Token 用量统计、高级上下文管理、多模型任务分配；不默认打包本地大模型。
- [x] 个人数据配置化（profile），移除硬编码称呼。
- [x] 完成 `/api/*` 兼容性核对，现有 UI 无可见回归。

验收：逻辑集中于 core 且无平台 API 依赖；核心服务可脱离 Express 单测；流式在浏览器可用且可停止；旧功能回归通过；未提前实现延后项。

## 7. P2：本地数据层与离线基础

- [x] **Web 数据引擎 Spike（先验证再定型，不提前锁定 IndexedDB）**：对 SQLite WASM + OPFS 做小规模技术验证，重点验证：主流浏览器兼容性、PWA 离线持久化、SQL 迁移文件复用、FTS5 全文检索支持、事务与并发行为、多标签页访问、数据备份与恢复、浏览器存储配额及数据清理风险、初始化速度/内存占用/查询性能。（2026-01-01 完成：`spikes/sqlite-opfs/`，Chrome 159 实测通过迁移/FTS5/事务/外键/导出恢复/刷新持久化/多标签；生产构建通过；正式实现补充验证了 Chrome 下 Service Worker 离线加载；Firefox/Safari/移动端仍未实测）
- [x] 引擎选择：若 Spike 通过，优先采用 **Windows 原生 SQLite + Android 原生 SQLite + Web/PWA SQLite WASM + OPFS**，尽可能共享表结构、SQL 查询、迁移规则与数据契约；若无法满足实际要求，再回退 IndexedDB，并在决策日志中明确双数据引擎的长期维护成本。始终保留 Repository 抽象，核心业务不绑定具体驱动。（选定标准 `opfs` VFS + COOP/COEP：支持多标签页；`opfs-sahpool` 无需跨源隔离但不支持多标签，仅作降级备选；暂不回退 IndexedDB；详见 `spikes/sqlite-opfs/README.md` 与决策日志）
- [x] 数据导入导出与校验（zod）；备份/恢复 UI；数据一致性（写入事务、失败回滚）。（`DataModal` 支持 JSON 导出/导入、SQLite `.db` 导出/恢复；导入 Zod 校验、事务写入、导入前自动保存 JSON 备份；共享 SqlRepository 测试覆盖非法导入不破坏数据、导出/导入往返）
- [x] 基础 PWA：manifest、图标（含 maskable）、Service Worker 缓存应用壳、安装、更新提示（可提前在 P1 末尾落地）。（`public/manifest.webmanifest`、4 个 192/512 图标、Vite 插件生成带预缓存清单的 `dist/sw.js`、安装入口、更新横幅、离线提示）
- [x] 离线能力建立在稳定数据层上：课程阅读、笔记、学习进度、复习等不依赖云端 AI 的功能离线可用；AI 不可用时其他功能正常运行并给出提示。（Web 数据层迁至浏览器 OPFS SQLite WASM worker；无状态 AI 代理 `/api/ai/*`；e2e 验证离线 reload、离线建任务与 AI 离线提示）
- [x] 响应式布局与移动端安全区/触控检查；长列表与 Markdown 渲染性能基线。（viewport-fit=cover、safe-area 底部/顶部适配、触控最小高度；Markdown 3905 字符约 0.07ms/次；e2e 覆盖 390×844 视口无横向溢出）
- [x] 存储配额/清理提示与数据导出提醒（SQLite WASM+OPFS / IndexedDB / 缓存，按最终引擎实现）。（`数据与备份` 显示配额/占用与持久化状态、申请持久化存储；清理数据风险说明；未导出时提醒导出备份）

验收：断网可完成核心本地流程；在线 AI 恢复后正常；数据导入导出可往返；PWA 可安装。

## 8. P3：Windows 桌面应用（Tauri 2）

- [x] 评估并选定 Tauri 2 最新稳定（api 2.13.x / cli 2.13.x / plugin-sql 2.7.x）；此时引入 npm workspaces 与目标目录。（选定 Tauri 2.13.0 / CLI 2.13.1 / plugin-sql 2.7.0 / plugin-dialog 2.9.0 / plugin-http 2.10.0；npm workspaces 管理 `apps/desktop`，根 `.cargo/config.toml` 设 `target/`）
- [x] 首选：Tauri WebView + `tauri-plugin-sql` 直接运行 core 与客户端 SQLite 仓储；系统应用数据目录；本地文件管理与导入导出；离线学习；宣布不再默认依赖 Node 服务端。（`apps/desktop` 嵌入同一 Vite 构建；SQLite 位于 `%APPDATA%\com.ulh.learninghub\learning-hub.db`；共享 core 异步仓储 + 迁移/种子；JSON 与桌面版 `.db` 导出/恢复；桌面运行不依赖 Node）
- [x] AI Key 存系统凭据或 Stronghold（评估 `plugin-stronghold` 2.4.x 与系统钥匙串），提供从 `localStorage` 一次性迁移。（采用 Windows 凭据管理器 `keyring` 3.6：目标名 `ai-api-key.com.ulh.learninghub`；旧 localStorage Key 一次性迁入后清理，未记住时仅内存；`tests/key-store.test.ts` 覆盖）
- [x] AI 请求走 Tauri HTTP 能力（避免 WebView CORS 限制）。（`tauri-plugin-http` 2.10 直连，scope 仅 HTTPS 与 localhost/127.0.0.1；本机 mock 验证 SSE 流式与取消）
- [x] 过渡方案（仅在必要时）：保留 Express 作为 Node sidecar，须随机端口、一次性 token、仅 `127.0.0.1`；记录为临时方案及退场条件，不作为长期架构。（未采用：首选方案已覆盖 SQLite、文件与 HTTP，无 sidecar）
- [x] Tauri capabilities 最小权限、CSP、IPC 边界检查。（capability：`core:default`、`sql:default` + `sql:allow-execute`、`dialog:allow-open/save/message/confirm/ask`、`http:default` 白名单；CSP 仅 self/ipc 与内联样式；自定义命令校验 `.db` 完整性、11 张必需表、迁移版本 ≥1，并禁止覆盖当前数据库；详见风险表残余限制）
- [x] 独立安装包、图标、升级/卸载流程；安装后普通用户无需 Node/npm/浏览器。（NSIS `installMode=currentUser`、`webviewInstallMode=embedBootstrapper`；图标含 ico/png；实测静默 `/S` 安装到 `%LOCALAPPDATA%\Universal Learning Hub`、启动运行、卸载 `/S` 清理安装目录与 HKCU 卸载项且保留应用数据；未签名安装包需 SmartScreen 确认）
- [x] 性能基线：启动时间、空闲内存、CPU、安装包体积（先测量再定目标，不凭空承诺）。（release exe：进程启动到页面标题就绪 699ms，`performance.now()` 至“正在学习的课程”可见 421ms；空闲 5s 稳定后进程树 Working Set ≈366.1MB / Private ≈287.1MB（主进程 WS 31.8MB / Private 7.9MB）；总 CPU 5s 增量 0.016s（20 逻辑核 ≈0.02%）；NSIS 安装包 9.22 MiB，安装后约 35.3MB；以上为当前本机 Windows 10/11 + WebView2 实测基线）
- [x] 实际安装并验证核心流程（非仅编译通过）。（实际安装/启动/卸载：首次种子 5 课/29 阶段/182 知识点/11 实验/4 活动；验证本地数据读写、Keyring 记住/清除/一次性迁移、AI mock 直连流式、JSON 导出下载与导入（含确认弹窗）、桌面版 `.db` 导出/恢复/非法文件拒绝/当前库覆盖保护、导入前备份、原生打开/保存对话框权限；`npm test` 13 文件 47 用例、`typecheck`、`lint`、`build`、`test:e2e` 7/7 均通过；capability 缺少 `dialog:allow-*` 导致 `confirm` 被 ACL 拦截的问题已修复并回归）

验收：Windows 安装包在目标系统安装、运行、导入现有种子内容、完成学习/AI/备份恢复/卸载；数据位于系统应用数据目录；离线可用。

## 9. P4：Android App 与 PWA

进入条件：P3 可交付或数据层稳定。先做 Tauri 2 Mobile 与 Capacitor 9 对比评估（现有 React UI 复用、SQLite、安全存储、插件生态、Android 兼容性、构建发布成本、长期维护成本）；若无明显优势，采用 Windows Tauri + Android Capacitor。

- [ ] Capacitor 9（core/cli 9.2.1）壳加载同一 Web 构建；Node ≥24。
- [ ] 数据层：`@capacitor-community/sqlite@9` 客户端 SQLite 仓储（复用迁移 SQL）或经评估的等价方案；不能运行 Node/Express。
- [ ] 安全存储：基于 Android Keystore 的插件（如 secure-storage，需验证与 Capacitor 9 兼容）；Key 不入日志/同步。
- [ ] AI 请求使用 Capacitor 原生 HTTP 或等效方案处理 CORS。
- [ ] 手机/平板响应式：触屏目标、返回键、生命周期、软键盘、安全区、后台恢复。
- [ ] 离线课程阅读、本地学习记录、AI 导师、本地备份恢复。
- [ ] 独立 APK；CI 构建 debug APK；发布签名后续确认后配置。
- [ ] 真机/模拟器验证核心流程与电量/内存基线。

验收：APK 安装运行，核心流程离线可用，数据持久化，返回键正常，备份恢复通过。

## 10. P5：可选云同步与自托管（按真实需求启动）

- [ ] 用户可不登录使用全部本地功能；云同步可选。
- [ ] 依赖 P0-B 字段：`uid`、`user_id`、`device_id`、`rev/version`、`updated_at`、`deleted_at`、同步游标；当前无历史数据，可在需要时直接启用新 schema。
- [ ] 增量同步 API（pull/push）、幂等请求、失败恢复与重试；软删除保留周期。
- [ ] 冲突处理：用户内容字段级 LWW 但需结合服务端版本号/逻辑时钟，不能只依赖设备本地时间（处理时钟偏差、长期离线设备、多设备并发）；学习事件（activity/quiz_attempts/mistakes）追加式；SRS 状态整体带版本号。
- [ ] 账号体系：邮箱 + bcrypt + JWT 或 OAuth；公网部署必加鉴权、授权、限流、HTTPS。
- [ ] 禁止整库上传覆盖式同步；API Key/Token 绝不参与同步。
- [ ] 支持自托管服务部署文档；不提前引入 PostgreSQL/Redis，确有需要再评估。
- [ ] 同步端到端测试：并发修改、离线重连、删除竞争、重复请求幂等。

验收：双设备同步无丢失；冲突按策略收敛且可复现；未登录/离线不影响本地使用。

## 11. P6：长期功能增强（按真实需求）

- [ ] 全局知识搜索；SQLite FTS5 全文检索。
- [ ] AI 增强（从 P1 延后）：智能重试策略、完整模型能力声明、Token 用量统计、高级上下文管理、多模型任务分配；按真实需求逐项立项。
- [ ] 智能学习计划、个性化 AI 导师、错题分析、薄弱点分析、智能间隔复习。
- [ ] Markdown 笔记增强（链接、任务列表、代码复制）；课程导入导出；多学科扩展（Linux、网络、Python、Java、C++、数据库、AI 等，课程结构保持通用不硬编码）。
- [ ] 文档解析；可选 AI 知识库/RAG/向量检索；可选插件扩展（仅扩展点，不做动态插件系统）。
- [ ] 长期优化：键盘快捷键、无障碍、加载状态、错误反馈、长列表/Markdown 性能。

## 12. UI / 体验 / 性能原则

- 保留现有主要功能、布局、设计风格与深浅色；现代化但不做无意义视觉重写；轻量、少动画/模糊/高资源组件。
- Windows 桌面交互、Android 触屏交互、手机/平板响应式、合理加载与错误提示。
- 先建立性能基线（启动、页面切换、空闲内存、CPU、SQLite 查询、流式渲染、大课程加载、安装包体积、Android 电量），再定合理指标；不凭空承诺数据；不引入无明确收益的大依赖。

## 13. 安全与隐私规则

1. API Key 不进 Git、不进日志/错误/测试报告、不参与普通云同步。
2. 桌面使用系统安全凭据；Android 使用 Keystore 安全存储；Web 默认不长期明文保存，用户显式选择才持久化。
3. 不将真实密钥注入前端构建产物；不默认收集学习数据；遥测如有必须明示可关。
4. 校验所有外部输入；Markdown/HTML 安全处理（先转义后替换，链接协议白名单）。
5. AI 工具调用遵循最小权限；不允许 AI 自动执行未授权高风险操作；AI 代理不暴露为开放转发器。
6. 公网部署必须鉴权、授权、限流、HTTPS；本地 HTTP 仅回环且有访问认证。
7. 安全检查只输出脱敏结果；发现泄露密钥建议撤销与轮换。

## 14. 阶段验收标准与汇报模板

每阶段按实际脚本执行：`npm run typecheck`、`npm run lint`、`npm test`、`npm run build`（缺脚本先补合理配置）。并检查：原有功能正常、核心 UI 无回归、数据库结构正确、种子课程完整、无新增安全风险、无不必要依赖、无性能退化、可回滚、文档已更新。Windows/Android 阶段必须实际构建安装包并在对应平台验证，不能只凭编译成功。

每阶段完成后输出：
1. 已完成任务；2. 修改文件清单；3. 测试结果；4. 构建结果；5. 技术决策；6. 剩余问题；7. 风险与回滚方式；8. 下一阶段建议。

## 15. 风险登记与回滚

| 风险 | 等级 | 缓解 / 回滚 |
|---|---|---|
| 升级/迁移导致数据或种子丢失 | 高 | 迁移前备份；临时库测试；只增不删；种子完整性测试；失败回滚提交与数据库备份 |
| Node 24/原生模块/插件兼容问题 | 中 | `.nvmrc` 固定；逐项升级；CI 验证；有问题回退单次升级提交 |
| 重构破坏 UI/API 行为 | 中 | 保持 `/api` 兼容；每阶段跑集成 + Playwright 冒烟；小步提交可回滚 |
| Capacitor 无法运行 Node 服务 | 高 | 提前抽象 Repository；客户端 SQLite 适配；不为 Android 设计 sidecar |
| Tauri sidecar 体积/端口安全 | 中 | 仅过渡：回环 + 随机端口 + 一次性 token；最终用 Tauri SQL |
| Tauri/Capacitor 插件与 Node 24/Vite 8 实际兼容性未验证 | 中 | Tauri 2.13 + plugin-sql/http/dialog 已在 Windows 实测通过；Capacitor 9 仍待 P4 验证 |
| 桌面版 `.db` 备份与浏览器版不互通 | 中 | 桌面版恢复只接受桌面版导出的 `.db`（校验必需表/迁移版本）；跨端迁移使用 JSON；后续若统一校验逻辑再放开 |
| 桌面安装包未签名、WebView2 依赖与 Rust 工具链限制 | 中 | 当前 per-user NSIS 内置 WebView2 引导器；发布前评估代码签名与固定 WebView2 Runtime；本机仅验证 Rust 1.97 GNU 构建 |
| 桌面自定义文件命令路径未做 fs scope 限制；JSON 备份依赖 WebView2 下载/文件选择 | 中 | 自定义命令仅做 `.db` 完整性/表/迁移校验与当前库覆盖保护，路径来自用户选择/前端；CSP 与本地可信前端降低风险，后续可加 fs 白名单或统一由 Rust 处理 JSON；JSON 导出已测下载事件，默认保存路径依赖 WebView2 设置 |
| Web OPFS/WASM 跨浏览器、多标签并发与 COOP/COEP 影响 | 中 | Spike 与 P2 实现仅实测 Chrome；Firefox/Safari/移动端仍需补测（Safari <17 不支持当前 OPFS VFS）；正式发布前补多标签并发写冲突压测；必要时降级 `opfs-sahpool`（单标签限制）或 IndexedDB；评估 COOP/COEP 对后续跨源资源的影响 |
| Web 客户端 OPFS 与服务端兼容 API 数据分离 | 中 | UI 只读写浏览器 OPFS；`data/learning-hub.db` 仅服务端兼容 API/测试使用并在 README 说明；P5 同步前明确兼容层去留，避免用户误把服务端数据库当主数据 |
| API Key 迁移丢失或泄露 | 中 | 一次性迁移入口；默认不明文持久化；迁移/日志测试 |
| 个人数据已在 Git 历史 | 中 | 清理当前文件中的个人信息；历史改写需用户确认（默认不重写） |
| 依赖大版本升级（Vite 8、Express 5、TS 7 暂缓） | 中 | 测试网后逐项升级；TS 7 等 lint 生态支持 |
| 模型 Provider 差异/限流/超时 | 中 | 流式取消与超时；统一错误提示；完整能力声明与智能重试延后至 P6/按需 |
| 云端多租户与同步冲突 | 高 | Key 不入服务端；JWT+HTTPS+限流；逻辑时钟/版本号；同步测试 |
| 范围蔓延（插件/Agent/RAG/微服务） | 中 | 严格遵守非目标；新需求先记决策日志再评估 |

回滚要求：每个阶段在独立分支提交；重大升级单独 commit；数据库结构变化必须配对备份与恢复流程；CI 失败不合并。

## 16. 决策日志

| 日期 | 决策 | 原因 / 取舍 |
|---|---|---|
| 2026-12-31 | Node 统一 24 LTS，CI 由 22 改 24 | Capacitor 9 CLI 需 ≥24；Vitest 5/better-sqlite3 13 满足；本机已是 24.24.0；26 最新 LTS 过新避风险 |
| 2026-12-31 | TypeScript 保持 5.9.x，不升 7.1.2 | typescript-eslint 8.79 peer `<6.1.0`，生态未就绪 |
| 2026-12-31 | 移除 Drizzle ORM（不升级） | 项目未使用其查询；high 漏洞 GHSA-gpj5-g38j-94v9；schema.ts 与 DDL 重复；SQL 迁移作唯一事实源 |
| 2026-12-31 | 保留 Express，升级 5.3.0；不迁 Hono | 本地/自托管 Node 场景 Hono 收益有限、迁移成本不划算；有边缘需求再评估 |
| 2026-12-31 | 新 schema 保留 INTEGER 主键 + `uid` | 无历史数据可重建，但 rowid 便于 SQLite 性能与 FTS；同步用 uid |
| 2026-12-31 | 备份使用 better-sqlite3 在线 `backup()` | WAL 模式下比直接复制文件安全；需测试恢复 |
| 2026-12-31 | Web 端默认不长期明文保存 Key | 安全要求；默认内存/会话，用户显式勾选才写 localStorage |
| 2026-12-31 | 不提前锁定 Web 数据引擎；P2 先做 SQLite WASM+OPFS Spike | 若通过则三端共享表结构/SQL/迁移/FTS5；失败再回退 IndexedDB 并记录双引擎维护成本 |
| 2026-12-31 | P1 AI 仅做统一接口、现有接入、流式、停止、基础超时与跨平台传输验证 | 控制 P1 范围，聚焦核心分层；重试/能力声明/Token 统计/高级上下文/多模型分配延后至 P6 或按需立项 |
| 2026-12-31 | Tauri 首选插件 SQL 直连，sidecar 仅过渡 | 减少进程/体积/端口安全成本；长期维护更低 |
| 2026-12-31 | 多端时再引入 npm workspaces | 避免过早 monorepo 与空模块 |
| 2026-12-31 | 测试策略改为风险驱动，不强制总覆盖率 70% | 高风险算法/数据/AI 异常充分测，UI 用冒烟 |
| 2026-12-31 | AI 流式输出提前到 P1 | 体验与跨平台复用收益高；v2.1 起完整能力声明/智能重试/Token 统计等不在 P1 范围 |
| 2026-12-31 | P0-A：AI 代理保持任意 https 目标（本机回环 BYOK），不加目标限制/限流/响应上限/请求日志；各类错误消息对 apiKey 脱敏 | 单用户本机场景，滥用面有限；错误响应不回显 Key；公网部署时再按计划加限制 |
| 2026-12-31 | P0-A：CI 加 `permissions: contents: read`，Actions 暂不固定 SHA；Node 仍 22 | 最小权限先落地；无密钥/发布工作流时固定 SHA 维护成本大于收益；Node 24 在 P0-D 升级 |
| 2026-12-31 | P0-A：安全测试先用 Node 内置 `node --test` + `tsx`，P0-C 再迁 Vitest | 不提前引入测试框架；当前测试零新依赖、可 `npm test` 运行 |
| 2026-12-31 | P0-A：Web Key 默认仅内存，勾选“记住”才写 localStorage；旧版已持久化 Key 首次加载迁入内存并从 localStorage 清除 | 默认最小化明文留存；旧数据不残留；刷新丢失 Key 属预期 |
| 2026-12-31 | P0-A：当前工作区个人文案改为通用示例（首页称呼/副标题、种子个人计划与学习记录）；TUTOR_SYSTEM 本无个人身份不改；Git 历史经单独确认后已改写 | 历史改写需单独确认（已于当日确认执行，见下行）；README 中 GitHub 用户名/版权与 Git 作者元数据保留 |
| 2026-12-31 | P0-B：实现 v1 schema，全部表增加 `uid`(UUIDv7)/`created_at`/`updated_at`/`deleted_at`/`rev`；每连接开启 `PRAGMA foreign_keys=ON`，子表外键 `ON DELETE CASCADE`；索引覆盖 course_id/stage_id/next_review_at/updated_at | 同步未启用前采用物理删除（级联由外键完成），`deleted_at` 仅预留供 P5 软删除，当前无软删除行故查询不加过滤；`rev` 随 UPDATE 自增 |
| 2026-12-31 | P0-B：移除 `mistakes.lesson_id` 与 `tasks.due_date` | 代码从未写入/读取这两列，按计划二选一取“从 schema 移除”，避免虚假字段 |
| 2026-12-31 | P0-B：版本管理用 `schema_migrations` 表 + `server/migrations/NNN_*.sql`，事务内应用且可重复执行；旧版无版本表数据库启动时改名 `.legacy-<时间戳>.bak` 后按新结构重建 | 无真实历史数据、不做旧结构兼容；保留原文件可回滚；种子按新结构从零导入 |
| 2026-12-31 | P0-B 前置执行两项 P0-D 工作：`better-sqlite3` 11.10 → 13.2.0（独立提交）、移除 `drizzle-orm` 依赖与 `server/schema.ts` 及未使用 `db` 导出 | Node 24 无 better-sqlite3 11 预编译包，阻塞 P0-B 运行与测试；旧 `db.ts` 重建为无 Drizzle 的 `db-core.ts`；`npm audit --omit=dev` 归零 |
| 2026-12-31 | P0-B：修复种子孤儿数据后按新 schema 导入（courses 5 / stages 29 / lessons 182 / labs 11 / activity 4）；JSON 导出导入现为基本结构校验，zod 校验与 UI 留 P1/P2 | activity 中引用不存在课程 5 的记录在 FK 下非法，已移除；备份用在线 `backup()`，恢复在连接关闭后校验并替换文件 |
| 2026-12-31 | 改写 Git 历史：过滤所有旧提交中的称呼与个人学习记录文案；删除 `refs/original`、清空 reflog 并 gc；移除本地 `origin/main` 跟踪引用（未推送） | 本地旧对象已不可达；全部历史提交哈希变化；远端仓库替换需用户确认后 `git push --force`（或 `--force-with-lease`），在此之前远端仍含旧历史 |
| 2026-12-31 | 审核修复：`redactKey` 仅替换长度 ≥4 的 key，上游非字符串 `error.message` 回退为响应文本；模型展示改按已保存的 `model` 判断；`engines.node` 暂定 `>=22`（P0-D 再升 24 + `.nvmrc`）；`.gitignore` 放行 `.env.example` 与 `data/backups/` | 修复 P0-A 引入的刷新后“未配置模型”误判与上游错误消息可能触发 `split` 的类型错误；依赖 better-sqlite3@13 要求 Node ≥22 |
| 2026-12-31 | `POST /api/import` 导入前自动在线备份到 `data/backups/before-import-<时间戳>.db` 并在响应返回路径；启动时如发生旧库改名则打印备份路径；仓库暂不提供恢复 API | 导入为破坏性操作，自动备份降低误导入丢数据风险；恢复仍需停服手工操作，避免运行中替换数据库文件 |
| 2026-12-31 | P0-C：从 `node --test` 迁移到 Vitest 5；SRS/判分/统计抽到 `src/lib/learning.ts` 供前后端共用并单测；`server/app.ts` 导出 `createApp()` 以便集成测试注入临时库，`server/index.ts` 仅做启动 | 复用同一份业务逻辑，避免测试针对副本；集成测试用临时 `ULH_DATA_DIR` 并通过 `vi.mock` 替换 AI 调用，不访问网络与真实数据库 |
| 2026-12-31 | P0-C：ESLint 10 flat config + typescript-eslint 8.79 + Prettier；对现有代码全量 Prettier 格式化；关闭 `no-explicit-any`（存量代码大量 any，P1 随契约类型逐步替换） | 先建立可执行的 `lint`/`format:check` 基线；`no-empty` 允许空 catch（AI JSON 解析等容错分支）；一次性机械格式化避免后续混合风格 |
| 2026-12-31 | P0-C：Playwright 冒烟本地默认复用系统 Chrome（`channel: 'chrome'`），CI 安装并缓存官方 Chromium；关闭按钮补 `aria-label="关闭"` 便于测试与可访问性 | Playwright 官方 CDN 下载 300MB+ 缓慢；Windows 本机已有 Chrome，CI 无系统浏览器再缓存安装；仅加一个无障碍属性，不改业务行为 |
| 2026-12-31 | P0-C：CI 升 Node 24，补 `lint`/`format:check`/`test`/`build`/Playwright e2e（缓存浏览器）；覆盖率仅统计高风险逻辑文件（learning/markdown/ai/db-core/app），不设全项目 70% 阈值 | 测试验收以高风险逻辑与核心冒烟为准，避免为普通 UI 追求覆盖率数字；`.nvmrc`/`engines` 升 24 留待 P0-D 一并处理 |
| 2026-12-31 | P0-D：Express 4.22.3 → 5.3.0，`@types/express` → 5.0.6；`app.get('*')` 改为 Express 5 语法 `app.get('/{*splat}')` | Express 5 不再支持裸 `*` 通配路由（启动会抛 PathError）；其余中间件/错误处理与现有 `wrap()` 兼容；API 集成测试与 e2e 全绿 |
| 2026-12-31 | P0-D：Vite 6.4.6 → 8.4.6、`@vitejs/plugin-react` 4.7.0 → 6.4.0、`tailwindcss`/`@tailwindcss/vite` → 4.3.5；`vite.config.ts` 无需改动 | 构建耗时约 1.3s → 0.25s，dev(5173)/preview(4173) 返回 200，e2e 全绿；`@tailwindcss/vite` 4.3.5 已声明支持 Vite 8 |
| 2026-12-31 | P0-D：固定运行时 `.nvmrc`=24、`engines.node >=24`、`@types/node` 24.19.5、TypeScript 保持 5.9.x、`start.bat` 提示改 Node 24；lucide-react 仍 0.525、未引入 Hono | 与 Node 24 LTS 运行时和 CI 一致；TS 7 与 typescript-eslint 尚不兼容；lucide 1.x 与 Hono 按计划延后；`package-lock.json` 与声明一致，`npm audit --omit=dev` 为 0 |
| 2027-01-01 | P1：纯 TS 核心放 `packages/core`（models/srs/quiz/stats/markdown/errors/ai 工具/sse/profile/接口），`packages/contracts` 引入 zod 4 做请求与 AI 输出校验；`src/lib/learning.ts`、`src/lib/markdown.ts`、`server/ai.ts` 用 re-export 保持旧导入路径；暂不迁 monorepo/npm workspaces | 满足核心无平台依赖、服务端与前端共享逻辑和校验；按路线图 P3 多端时再切 workspaces，避免提前建立包管理复杂度 |
| 2027-01-01 | P1：异步 `Repository` 接口定义在 core，现有全部 SQL 搬到 `server/repository.ts`（sqlite-node 适配器）；`server/services.ts` 仅依赖 Repository/AiProvider 接口，可脱离 Express 单测；`server/app.ts` 只做路由、zod 校验与统一错误处理 `{ error: { code, message } }`；错误状态映射 400/404/409/502/500；`server/config.ts` 集中端口/数据目录/dist；请求中的 apiKey 仍对错误消息脱敏 | 分层后业务可独立测试，路由更薄；P3 再迁 `packages/sqlite-node`，P1 不建空包；统一错误对象会改变非 2xx 响应形状，前端 `api` 客户端已同步解析并保留兼容旧字符串错误的能力 |
| 2027-01-01 | P1 AI：`server/ai-provider.ts` 实现 OpenAI 兼容 `AiProvider`（chat/stream/test/listModels），保留 JSON 模式失败降级；`POST /api/tutor/stream` 用 SSE 增量输出，客户端 AbortController 取消并传播到上游 fetch，服务端在完成或中止时保存已生成内容；120s 超时统一为 AI_UPSTREAM/VALIDATION；旧 `chat`/`listModels` 等导出保留 | 保留现有 DeepSeek/通义/Kimi/GLM/OpenAI/OpenRouter/Ollama/自定义接入与非流式 `/api/tutor` 兼容；仅实现 P1 范围内的流式/停止/错误处理，智能重试、能力声明、Token 统计等继续延后 |
| 2027-01-01 | P1 跨平台流式小规模验证：浏览器端用 Playwright + 本机 mock 上游验证 SSE 增量、停止生成与不继续输出；Node 侧验证 provider SSE 解析、流式错误脱敏、中止后部分内容落库；桌面 Tauri 2 / 移动 Capacitor 9 未在本机运行验证，评估为 Tauri 需在 P3 验证 plugin-http/native fetch 的流式响应支持，CapacitorHttp 可能整体缓冲，P4 可评估 WebView fetch（CORS 受限）或原生 HTTP 插件 | 本阶段只做可行性与 Web/Node 实测，不提前引入桌面/移动依赖；剩余风险登记在风险表并在 P3/P4 先 Spike 再定稿 |
| 2027-01-01 | P1 前端：`src/App.tsx` 拆分为 `views/`、`components/`、`hooks/`、`lib/`、`config/`；hash 路由（`#/home`、`#/courses`、`#/course/:id` 等）支持刷新与返回键；`WebKeyStore` 实现 `KeyStore` 接口；`profile.ts` 配置化首页称呼/副标题；前端业务代码 `any` 清零 | 结构可维护且保持现有视觉与交互；hash 路由无需服务端改动即可刷新/返回；Key 策略不变（默认内存，勾选才 localStorage）；称呼默认留空保持原有通用问候，避免个人信息进入仓库 |
| 2027-01-01 | P2 Web 数据引擎 Spike（`spikes/sqlite-opfs/`，`@sqlite.org/sqlite-wasm@3.55.0-build1`，Chrome 159）：标准 `opfs` VFS 需 COOP/COEP 与 SharedArrayBuffer，初始化 ~62ms，100 次查询 ~97ms，迁移复用/FTS5/事务/外键/在线导出导入/刷新持久化/多标签读写均通过；`opfs-sahpool` 无需跨源隔离（无 COOP/COEP 可运行，初始化 ~91ms，查询 ~45ms，迁移/种子/FTS5/导出恢复/持久化通过），但第二标签页报 `NoModificationAllowedError`；标准 opfs 生产构建可由 Vite 产出 wasm/worker 资源（wasm 909KB/gzip 420KB）；种子 5 课/29 阶段/182 知识点/11 实验/4 活动，DB 约 516KB；Chrome 新上下文 quota≈10GB、persisted=false | 选定**标准 `opfs` VFS + COOP/COEP** 作为 Web/PWA 数据引擎（多标签页是本地 Web 应用基本用法，sahpool 单标签限制不可接受）；`opfs-sahpool` 仅在 headers 无法启用时作降级备选；暂不回退 IndexedDB。正式实现需给 Express 静态响应和 Vite dev/preview 加 COOP/COEP、Service Worker 缓存 wasm/worker/应用壳，并补测 Firefox/Safari/移动端、并发写锁、`busy_timeout`、离线 PWA 与配额清理提示；这些未在 Spike 中实测（仅 Chrome，PWA 离线未验证），已登记风险 |
| 2027-01-01 | P2 Spike 范围控制：Spike 脚本保留在 `spikes/sqlite-opfs/`（独立运行）；`@sqlite.org/sqlite-wasm@3.55.0-build1` 在正式实现时移入 `dependencies`（前端运行时依赖） | 先验证再定型，Spike 的 README 记录实测数据、限制与后续实现清单；主应用复用同一依赖，不引入第二个数据引擎 |
| 2027-01-01 | P2 客户端数据层：共享 `SqlRepository`、`migrateDatabase`、`seedDatabase` 抽到 `packages/core`（`SyncDatabase` 同步接口）；服务端 `server/sql-adapter.ts` 适配 better-sqlite3，浏览器 `src/workers/db.worker.ts` 适配 SQLite WASM；前端 `api()` 将原 `/api/*` 数据路径分派到本地 `LearningService`（OPFS `/learning-hub.db`），不再调用服务端数据接口；AI 通过无状态代理 `POST /api/ai/complete`、`POST /api/ai/stream`（复用现有 `/api/ai/test`、`/api/ai/models`）；Express 与 Vite dev/preview 发送 COOP/COEP；服务端旧 `/api/*` SQLite 接口保留兼容 | 前后端共用同一套 SQL/迁移/种子，核心服务可在浏览器与服务端运行；UI 数据真正离线本地化；服务端变为静态/PWA + AI 代理 + 兼容 API。取舍：`data/learning-hub.db` 不再是 Web 界面主数据，仅服务端兼容 API 使用，需在 README 明确避免误判；COOP/COEP 限制后续跨源资源需 opt-in；`busy_timeout=5000` 用于多标签并发；AI 代理失败（离线/服务未启动）返回可读提示而不影响本地功能 |
| 2027-01-01 | P2 PWA/离线/备份/体验：`public/manifest.webmanifest` + maskable 图标；`public/sw.js` 模板由 Vite `closeBundle` 插件注入 hashed 预缓存清单生成 `dist/sw.js`（导航 network-first 回退 index、静态资源 cache-first、不缓存 `/api/`）；`usePwa` 处理注册、更新横幅（`SKIP_WAITING` + controllerchange reload）、安装入口、在线/离线状态；`DataModal` 提供 JSON 导出/导入（Zod 校验、事务写入、导入前自动 OPFS JSON 备份）、SQLite `.db` 导出/恢复（恢复前自动备份）、存储配额/持久化/上次导出与导出提醒；移动端 safe-area 与 48px 底部导航触控目标。e2e 覆盖离线 reload、离线创建任务、AI 离线提示、数据导出/非法导入回滚/恢复、移动视口 | 离线核心流程在已加载过应用后可用；数据清理风险与导出提醒降低丢失风险；PWA 更新采用用户确认后刷新；与 P2 验收“断网可完成核心本地流程、在线 AI 恢复后正常、导入导出往返、PWA 可安装”对齐（安装在 e2e 无头环境无法验证 UI 提示，仅验证 manifest/SW 与可安装要素） |
| 2027-01-01 | P2 性能基线：`renderMd` 处理 `server/lesson176.md`（3905 字符）2000 次耗时 139.9ms（约 0.07ms/次，输出 5065 字符）；WASM 种子/初始化/查询按 Spike 实测（初始化 ~57-91ms、种子 ~45-65ms、100 次课程查询约 91ms 标准 opfs）；e2e 主流程约 1s 量级 | 先记录基线不做无依据承诺；后续 P6 优化长列表/搜索/渲染时对比；需注意测量环境为本地 Windows Chrome，不代表低端移动设备 |
| 2027-01-02 | P3 选型与架构：Tauri 2.13.0 + CLI 2.13.1 + `tauri-plugin-sql` 2.7.0 + `tauri-plugin-http` 2.10.0 + `tauri-plugin-dialog` 2.9.0；引入 npm workspaces（`apps/desktop`）与根 `.cargo/config.toml`（`target-dir=target`）；桌面版嵌入同一 Vite 构建，使用 `tauri-plugin-sql` 直接运行共享 core 异步仓储/迁移/种子（`001_initial`），不采用 Express sidecar；本地 SQLite 位于 `%APPDATA%\com.ulh.learninghub\learning-hub.db`，导入前备份在 `backups/before-import-*.json`；Web 仍保留 Express（静态/PWA 壳、浏览器 AI 代理、兼容 API），桌面运行时不需要 Node | `tauri-plugin-sql` 已覆盖本地 SQLite 读写、无需 Node 进程/端口/token，降低体积与长期维护成本；sidecar 无必要故不实现；`@tauri-apps/plugin-sql` 与 Rust 端版本需匹配（2.7.0）；Rust 迁移内嵌 `server/migrations/001_initial.sql`，后续 schema 迁移必须同步更新 Rust 校验与迁移版本（当前只接受版本 ≥1 且校验 11 张应用表 + `_sqlx_migrations`） |
| 2027-01-02 | P3 Key/HTTP/权限：Key 存 Windows 凭据管理器（`keyring` 3.6，服务名 `com.ulh.learninghub`，目标 `ai-api-key.com.ulh.learninghub`），不选 `plugin-stronghold`；首次启动迁移旧 `localStorage` Key（`ulh-model-api-key` 或嵌入设置中的 Key）到 keyring 后清理，迁移失败不丢旧数据；未勾选记住时仅内存；AI 走 `plugin-http` 直连（绕过 CORS），HTTP scope 仅 `https://*`、`http://localhost:*`、`http://127.0.0.1:*`（URL pattern 不支持 `[::1]`）；capability 显式授予 `sql:allow-execute` 与 dialog 全部窗口弹窗权限（`dialog:allow-open/save/message/confirm/ask`），CSP 限制为 self/ipc + 内联样式；自定义 Rust 命令校验 `.db` 完整性/表/迁移并禁止覆盖当前库 | 系统凭据管理器无需额外主密码/Stronghold 文件管理，符合“系统安全凭据”约束；旧 Web Key 不残留明文；`window.confirm` 在 Tauri 中经 dialog ACL 转发，缺少 `dialog:allow-confirm/message` 会被拒绝（实测发现并修复：缺权限时导入/删除等确认流程静默失败）；HTTP URL pattern 对 IPv6 `[::1]` 报错，文档要求本机 Ollama 用 `localhost`/`127.0.0.1`；自定义文件命令当前无 fs 白名单（已记风险），仅允许用户选择/前端传入路径并做完整性校验 |
| 2027-01-02 | P3 安装包与验证：NSIS `installMode=currentUser`、`webviewInstallMode=embedBootstrapper`、bundle targets `nsis`；图标含 ico/png；使用 Rust 1.97 GNU 工具链（`apps/desktop/src-tauri/rust-toolchain.toml`）与仓库级 rsproxy 镜像；产物约 9.22 MiB；实测普通用户静默 `/S` 安装（`%LOCALAPPDATA%\Universal Learning Hub`）、重复安装覆盖升级、安装后启动（嵌入 `tauri.localhost` 页面、Service Worker 不注册、首次种子 5 课/29 阶段/182 知识点/11 实验/4 活动）、卸载 `/S`（清理安装目录与 HKCU 卸载项、保留应用数据）；桌面核心流程实测含 JSON 导出下载/导入确认、桌面版 `.db` 导出/恢复/非法文件拒绝/覆盖保护、Keyring 迁移、原生打开/保存对话框、本机 mock 上游 AI 流式/取消 | 普通用户无需管理员、Node、npm 或浏览器；WebView2 Runtime 作为系统组件要求，无 Runtime 时需联网由 bootstrapper 安装（离线安装需预装）；安装包未签名（SmartScreen 可能提示），正式发布前评估签名；Linux/macOS 未构建/验证；AI 未用真实服务商 Key 联网验证（本机 mock 验证协议/流式/取消）；JSON 导出依赖 WebView2 下载事件，默认保存路径由 WebView2 设置决定；桌面版 `.db` 仅桌面版可恢复，浏览器与桌面间迁移用 JSON |
| 2027-01-02 | P3 性能基线与验收：release exe 进程启动 → CDP 页面标题就绪约 699ms；页面 `performance.now()` 至“正在学习的课程”可见约 421ms；空闲 5s 稳定后进程树（主进程 + 6 个 WebView2 子进程）Working Set ≈366.1MB、Private ≈287.1MB（主进程 WS 33.36MB、Private 8.31MB）；5s CPU 增量 0.016s（20 逻辑核 ≈0.02%）；NSIS 安装包 9.22 MiB，安装后约 35.3MB（含 WebView2Loader.dll）；`npm run typecheck`/`lint`/`build` 与 `npm test`（13 文件 47 用例）、`npm run test:e2e`（7/7）通过；P3 验收范围为本机 Windows x64 + 已安装 WebView2 的实测基线 | 先测量后记录，不把本机数字当所有硬件承诺；进程树内存包含 WebView2 多进程基础开销；桌面版无真实 AI 服务商联网测试（需用户 BYOK 后按实际网络验证），也未做长时间稳定性/大数据量压测；P4 Android 尚未开始 |

## 17. 里程碑与版本规划

```
P0 安全/数据库/测试/升级    v0.1 稳定工程基础
P1 核心分层与 AI 系统       v0.2 核心架构
P2 本地数据层与离线基础     v0.3 本地数据层
P3 Windows Tauri 2         v0.4 Windows 桌面
P4 Android Capacitor + PWA v0.5 Android 与 PWA
P5 可选云同步              v0.6 可选云同步
P6 长期功能增强             v1.0 功能稳定、跨平台正式版
```

版本号可按实际进度调整，遵循语义化版本；发布相关文件（CHANGELOG、CONTRIBUTING、SECURITY、Issue/PR 模板、释放工作流）在进入对应阶段时补齐，不提前创建空内容。未经确认不推送、不发 Release、不发布安装包。

## 18. 本次修订说明

### v2.1（2026-12-31，整体路线图冻结）

- 采纳两项独立架构评审建议：
  1. P2 不提前锁定 IndexedDB；进入 P2 先做 SQLite WASM + OPFS 小规模 Spike（浏览器兼容、PWA 离线持久化、SQL 迁移复用、FTS5、事务/并发、多标签页、备份恢复、配额与清理风险、初始化与性能）；通过则 Windows/Android 原生 SQLite + Web/PWA SQLite WASM+OPFS，共享表结构/SQL/迁移/契约；失败回退 IndexedDB 并记录双引擎维护成本；保留 Repository 抽象。
  2. 收紧 P1 范围：AI 仅做统一 `AiProvider` 接口、保留现有模型接入、流式输出、停止生成、基础超时与错误处理、跨平台流式传输小规模验证；智能重试、完整能力声明、Token 统计、高级上下文管理、多模型任务分配延后至 P6 或按需单独立项。不新增独立阶段。
- 其余内容（整体架构、技术现代化方案、安全要求、开发纪律、阶段验收标准）保持不变。
- 后续不再进行大规模规划重写；按 P0-A 开始执行，不提前实施后续阶段。

### v2.0（2026-12-31）

- 阶段重组为 P0（A/B/C/D）–P6；P0-A/B/C/D 明确顺序与验收。
- 明确“无真实个人学习数据”，简化迁移：可重建数据库，不设计旧结构兼容层；保留课程/知识点/实验内容。
- Node 24 LTS、TypeScript 5.9.x、移除 Drizzle、保留 Express 5、AI 流式提前至 P1、Tauri 插件 SQL 优先、备份用在线 Backup API、CI 最小权限。
- 补充安全扫描结论、测试风险驱动策略、阶段汇报模板、决策日志、风险与回滚要求。
- 未验证事项：上述版本升级与插件兼容性尚未实测；Muse 评审原文未提供，仅整合转述要求；密钥扫描覆盖常见模式，不等同完整凭据审计。
