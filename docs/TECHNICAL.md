# dsh-user-habits 技术方案

> 对应 PRD：[PRD.md](./PRD.md)  
> 状态：脚手架已建立，M1 实现中

## 1. 技术定位

- **宿主**：DeepSeek Harness（DSH）
- **挂载目标**：`dsh web`
- **插件形态**：独立 cordis bundle 包
- **开发语言**：TypeScript
- **构建**：tsdown + tsc
- **存储（MVP）**：本地 JSON 文件，位于 DSH 插件数据目录
- **运行模型**：host 半区（Node）+ browser 半区（Web GUI）+ core 共享纯逻辑

## 2. 目录结构

```text
dsh-user-habits/
├── src/
│   ├── index.ts              # host 半区入口
│   ├── client/
│   │   ├── index.ts                  # browser 半区入口
│   │   ├── HabitsSettingsSection.tsx # 设置页 UI
│   │   ├── habits-api.ts             # 浏览器端 API client
│   │   └── locales.ts                # 中英文案
│   ├── host/
│   │   ├── json-store.ts     # 本地 JSON 存储
│   │   ├── extractor.ts      # 规则提取器（后续替换为 LLM）
│   │   └── routes.ts         # /api/dsh-user-habits 路由族
│   └── core/
│       ├── types.ts          # 数据模型类型
│       ├── confidence.ts     # 置信度/衰减/核心标签选择
│       ├── merge.ts          # 提取结果合并进 profile
│       ├── sensitive.ts      # 敏感信息过滤
│       ├── session-tracker.ts# 会话快照 diff / 空闲检测
│       └── store.ts          # 存储接口 + 内存实现
├── tests/
│   ├── core/                 # 核心逻辑单测
│   └── host/                 # host 存储/提取单测
├── docs/
│   ├── PRD.md
│   └── TECHNICAL.md
├── cordis.patch.yml
├── package.json
├── tsconfig.json
├── tsconfig.build.json
├── tsdown.config.ts
└── vitest.config.ts
```

## 3. 模块设计

### 3.1 Host 半区（`src/index.ts`）

职责：

- 监听官方会话生命周期事件；
- 运行轻量信号采集器；
- 在触发时机执行提取；
- 维护本地存储；
- 暴露查询/管理 API；
- 尊重会话豁免。

已确认的官方会话事件 API（`@deepseek-ai/dsh-session`）：

| 事件 | 含义 |
|---|---|
| `session/created` | 会话进入 SessionStore |
| `session/disposed` | 会话离开 SessionStore（相当于 host 侧“会话结束”） |
| `session/event` | 会话日志追加事件，可用于信号采集 |
| `session/flush` | 持久化检查点，可用于刷新本地存储 |

当前实现：

- `session/created` 建立内存会话档案；
- `session/event` 采集工具调用等轻量信号；
- `session/disposed` 触发提取并合并到 profile；
- 空闲检测通过轮询 `ctx.sessions.list()` + 最后事件时间实现，空闲也会触发提取；
- 本地存储使用 `JsonUserHabitsStore`；
- 提取器使用 `LlmExtractor`（读取 session 的 derived messages，调用会话自身的 provider/model 生成标签和摘要），失败时回退到 `RuleBasedExtractor`。

已落地模块：

```text
SessionLifecycleListener   -> src/index.ts
SignalCollector            -> src/index.ts
ExtractorOrchestrator      -> src/index.ts + src/host/extractor.ts
LocalStore                 -> src/host/json-store.ts
HabitsApiRouter            -> src/host/routes.ts
LlmExtractor               -> src/host/extractor.ts
```

### 3.2 Browser 半区（`src/client/`）

M1 已实现：

- 注册一级设置分区“用户习惯基底”（`settings.section`）；
- 展示习惯标签列表；
- 支持标签启用/禁用/删除；
- 展示偏好摘要；
- 新建会话基底选择器（`conversation.input.dock`，仅空白会话显示）；
- 自定义标签选择器（勾选具体标签注入）；
- 活跃会话内显示“已注入习惯基底”并可一键关闭注入；
- 通过 host 动态 system-prompt section 注入所选习惯基底；
- 标签编辑（文本/置信度）；
- Skill 草稿列表 / 启用 / 删除；
- 置信度衰减设置（decayDays / decayFactor）；
- 中英文案。

待实现：

- Skill 自动生成（host 侧生成逻辑）。

### 3.3 Core 共享区（`src/core/`）

职责：

- 数据模型；
- 置信度合并与衰减；
- 核心标签选择；
- 敏感信息过滤；
- 存储接口；
- 未来：Skill 生成阈值判断、注入文本格式化。

## 4. 数据模型

核心类型已落地在 `src/core/types.ts`：

- `HabitTag`
- `HabitSummary`
- `HabitSkill`
- `UserHabitProfile`
- `SessionSignals`
- `SessionHabitArchive`
- `UserHabitsSettings`

关键字段：

```ts
interface HabitTag {
  id: string
  level: 'user' | 'project' | 'scene'
  scope: { projectId?: string | null; scene?: SceneKind | null }
  tag: string
  confidence: number
  occurrences: number
  sourceSessions: string[]
  firstSeenAt: string
  lastSeenAt: string
  status: 'active' | 'disabled' | 'deleted'
  userEdited: boolean
}
```

## 5. 存储设计（MVP）

### 5.1 文件位置

```text
$DSH_HOME/plugins/dsh-user-habits/
├── profile.json          # UserHabitProfile
└── sessions/
    └── <sessionId>.json  # SessionHabitArchive
```

### 5.2 写策略

- 小文件、低频率写入；
- 每次写前先 `redactSensitive`；
- 写失败时保留内存副本，下次重试；
- 数据文件损坏时回退到空档案，不阻塞 DSH 启动。

### 5.3 后续演进

- 数据量增大后迁移 SQLite；
- 保留 `schemaVersion` 以便迁移。

## 6. 提取流水线

### 6.1 信号采集（实时）

不调用 LLM，仅记录：

- 消息语言；
- 调用工具名；
- 操作文件扩展名；
- 命令模式；
- 项目/工作区 ID。

### 6.2 完整提取（触发时）

M2 当前使用 `LlmExtractor`：读取 session 的 derived messages，调用会话自身的 provider/model，要求模型输出结构化 JSON（tags + summary）；失败时回退到 `RuleBasedExtractor`。

输入：

- 会话 derived messages（最近 30 条）；
- 会话 requestContext（provider/model）；
- 信号统计（作为回退输入）；
- 当前 profile。

输出：

- 新增/更新标签；
- 偏好摘要；
- 可选 Skill 草稿（M3）。

### 6.3 幂等合并

```text
对每个新标签：
  如果 profile 中不存在 → 新增
  如果存在 → 增加 occurrences、合并 confidence、追加 sourceSessions
  如果用户已禁用 → 不自动重新启用
```

## 7. 注入流水线

### 7.1 新建会话时

用户在新建会话界面选择：

- 不使用；
- 使用核心基底；
- 自定义选择。

### 7.2 核心基底生成

```ts
const tags = pickCoreTags(profile.tags, settings.coreTagLimit)
const summary = pickSummary(profile.summaries, scope)
const payload = formatInjection(summary, tags)  // ≤ 200-300 tokens
```

### 7.3 注入内容

```text
[用户偏好摘要]
用户偏好中文注释，写代码前通常先写测试，
常用 pnpm test 验证。

（以下为本次注入的核心标签）
- 偏好中文注释
- 习惯 TDD
- 使用 pnpm 验证

（以上内容仅供参考，可随时关闭）
```

### 7.4 关闭能力

- 会话内显示“已注入习惯基底”；
- 一键关闭后不再影响本次会话。

## 8. Skill 生成

### 8.1 触发条件

同一 `project + scene` 组合满足：

```text
sourceSessions 数量 >= settings.skillMinSessions        # 默认 3
高置信度标签数量 >= settings.skillMinHighConfidenceTags # 默认 3
```

### 8.2 状态机

```text
draft → enabled
draft → disabled
draft → deleted
```

- 默认 `draft`；
- 只有用户审核后才 `enabled`；
- 启用后写入用户技能目录，并交给 DSH 技能系统加载。

## 9. API 设计（Host）

已实现：

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/dsh-user-habits/health` | 健康检查 |
| GET | `/api/dsh-user-habits/tags` | 查询全部标签 |
| GET | `/api/dsh-user-habits/summaries` | 查询偏好摘要 |
| PATCH | `/api/dsh-user-habits/tags/:id` | 编辑标签 |
| DELETE | `/api/dsh-user-habits/tags/:id` | 删除标签（软删除） |
| POST | `/api/dsh-user-habits/tags/:id/disable` | 禁用标签 |
| POST | `/api/dsh-user-habits/tags/:id/enable` | 启用标签 |
| POST | `/api/dsh-user-habits/sessions/:id/extract` | 手动触发提取 |
| GET | `/api/dsh-user-habits/sessions/:id/base` | 查询会话习惯基底选择 |
| POST | `/api/dsh-user-habits/sessions/:id/base` | 设置会话习惯基底选择 |
| GET | `/api/dsh-user-habits/settings` | 查询插件设置 |
| PUT | `/api/dsh-user-habits/settings` | 更新插件设置 |
| GET | `/api/dsh-user-habits/skills` | 查询 Skill 草稿 |
| POST | `/api/dsh-user-habits/skills/:id/approve` | 审核启用 Skill |
| POST | `/api/dsh-user-habits/skills/:id/delete` | 删除 Skill |

待实现：

| 方法 | 路径 | 说明 |
|---|---|---|
| PUT | `/api/dsh-user-habits/summaries/:id` | 保存/编辑摘要 |
| POST | `/api/dsh-user-habits/sessions/:id/exclude` | 会话豁免 |

安全：

- 默认 loopback-only；
- 遵循 DSH 插件安全围栏；
- 安装 `dsh-remote-web-ui` 时可按需支持已配对设备 cookie 放行。

## 10. 关键实现顺序（M1）

- [x] 完成 `src/core/` 纯逻辑与单测；
- [x] 实现本地 JSON 存储（`src/host/json-store.ts`）；
- [x] 接入 host 会话生命周期监听；
- [x] 实现信号采集；
- [x] 实现空闲触发 + LLM 提取（失败回退规则）与合并；
- [x] 实现手动触发提取 API；
- [x] 实现设置页标签管理 UI（一级设置分区）；
- [x] 实现新建会话“使用/不使用核心基底”选择器；
- [x] 实现自定义标签选择器；
- [x] 实现注入状态提示与一键关闭；
- [x] 实现标签编辑（文本/置信度）；
- [x] 实现 Skill 草稿列表 / 启用 / 删除；
- [x] 实现置信度衰减设置（decayDays / decayFactor）；
- [x] 本地 `dsh plugin add link:` 安装与 `--dump-config` 挂载验证。

## 11. 构建与验证

```sh
pnpm install
pnpm run typecheck
pnpm test
pnpm run build
```

本地安装：

```sh
dsh plugin --profile web add link:/absolute/path/to/dsh-user-habits
```

验证点：

- `dsh --profile web --dump-config` 能看到 `user-habits` 行；
- 设置页出现“用户习惯基底”入口；
- 归档会话后生成标签；
- 新建会话可选择注入。

## 12. 开放技术问题

1. ✅ 已确认：`@deepseek-ai/dsh-session` 提供 `session/created` / `session/disposed` / `session/event` / `session/flush`，`session/disposed` 可作为 host 侧会话结束信号。
2. `dsh.client.inject` 与 client `inject` 的准确服务名需按 SDK 实际类型确认。
3. 设置页一级分区还是插件配置卡片，取决于 `settings.section` 与 `settings.plugin.item` 槽位可用性。
4. 新会话选择器应挂在哪个槽位，需确认 SDK 的会话创建入口扩展点。
5. Skill 写入 `~/.dsh/skills/` 还是插件自身管理，需确认 DSH 技能加载约定。
