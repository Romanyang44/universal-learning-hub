# SQLite WASM + OPFS Spike（P2 前置验证）

验证目标：在主流的本地优先 Web/PWA 场景中，用 SQLite WASM + OPFS 复用现有 SQL 迁移、种子数据和契约，判断是否采用它作为 Web 数据引擎。

## 运行

```bash
npx playwright test --config spikes/sqlite-opfs/playwright.config.ts
cd spikes/sqlite-opfs && npx vite build --config vite.config.ts   # 验证生产构建
```

- 依赖：`@sqlite.org/sqlite-wasm@3.55.0-build1`（P2 正式实现后已作为主应用 `dependencies`，Spike 复用同一版本）。
- 测试启动两个 Vite 开发服务器：8901 带 COOP/COEP，8902 不带；本地复用系统 Chrome（CI 用 Playwright Chromium）。
- 构建产物 `dist/` 已被根目录 `.gitignore` 忽略。

## 实测结果（2026-01-01，Chrome 159，Windows）

| 项目 | 标准 `opfs` VFS（需 COOP/COEP） | `opfs-sahpool` VFS（无需跨源隔离） |
|---|---|---|
| 跨源隔离 | 需要 `COOP: same-origin` + `COEP: require-corp` | 不需要；无 COOP/COEP 也能初始化和读写 |
| 初始化 | ~62ms（重开 ~50ms） | ~91ms（重开 ~58ms） |
| 复用 `server/migrations/001_initial.sql` | 通过，表/索引与迁移记录可重复执行 | 通过 |
| 导入现有种子（5 课 / 29 阶段 / 182 知识点 / 11 实验 / 4 活动） | 通过（~73ms） | 通过（~48ms） |
| FTS5 | 支持（`ENABLE_FTS5`），虚拟表建/查/删通过 | 支持 |
| 事务回滚/提交 | 通过 | 通过 |
| 外键 `ON DELETE CASCADE` | 通过 | 通过 |
| 在线导出/导入 | 通过（`sqlite3_js_db_export`，恢复 182 条知识点，文件头 `SQLite format 3`，约 516KB） | 通过（`pool.importDb`） |
| 刷新后持久化 | 通过（OPFS 跨 reload 保留） | 通过 |
| 多标签页 | 支持：第二标签页可打开、写入，第一标签页能看到其写入 | 不支持：第二标签页 `NoModificationAllowedError`（SyncAccessHandle 被占用） |
| 100 次课程查询 | ~97ms | ~45ms |
| 数据库完整性 | `PRAGMA integrity_check = ok` | `ok` |
| 生产构建 | 通过（`sqlite3.wasm` 909KB gzip 420KB，worker 异步代理与主 worker 正常产出哈希资源） | 同左（同一入口 worker 支持） |

浏览器存储估算：Chrome 无痕/新上下文下 `quota ≈ 10GB`、`usage = 0`、`navigator.storage.persisted() = false`（未请求持久化；正式实现应提示用户或请求 `persist()` 并做导出提醒）。

## 决策

采用 **标准 `opfs` VFS（SQLite WASM worker + COOP/COEP）** 作为 Web/PWA 数据引擎首选：

- 支持多标签页访问；数据量、迁移、FTS5、事务、备份导入导出均通过。
- 代价：Express 静态资源响应和 Vite dev/preview 必须发送 `Cross-Origin-Opener-Policy: same-origin` 与 `Cross-Origin-Embedder-Policy: require-corp`；应用目前无跨源前端资源，AI 请求走同源 `/api`，兼容成本可控。生产构建中 worker 与 wasm 资源已确认可产出，需在正式实现中验证 Service Worker 缓存与离线加载。
- `opfs-sahpool` 仅作为 COOP/COEP 无法启用时的备选：性能略好且不需跨源隔离，但单标签页限制与本地 Web 应用“多开/多标签”使用习惯冲突；如采用需额外加 Web Locks 单实例协调与提示。
- 暂不回退 IndexedDB：Spike 核心要求已通过。

## 未验证 / 风险

- 仅实测 Windows 上的 Chrome 159（Playwright 本地 Chrome）；Firefox、Safari(WebKit)、移动浏览器未实测（Safari <17 官方明确不支持当前 OPFS VFS）。正式实现/CI 需补充跨浏览器验证。
- 多标签页并发写冲突、`busy_timeout`、跨标签数据刷新未做压力测试；正式实现需用 Web Locks 或锁重试策略与测试覆盖。
- PWA 离线应用壳、Service Worker 缓存 wasm/worker、更新提示、配额清理提醒尚未实现（属于 P2 后续项）。
- 标准 `opfs` VFS 的 `sqlite3-opfs-async-proxy.js` 与 `sqlite3.wasm` 需纳入 Service Worker 缓存清单并处理版本更新，正式实现时验证。
