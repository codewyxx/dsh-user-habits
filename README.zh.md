# dsh-user-habits

DeepSeek Harness（DSH）跨会话用户习惯提取插件。

它会从 DSH 会话中提取 **用户级 / 项目级 / 场景级** 行为标签，记录标签来源会话与置信度/出现次数，让用户在设置页管理标签，并可在新建会话时选择注入一小段“偏好摘要”。

## 状态

脚手架 / MVP 进行中。详见 [PRD](./docs/PRD.md) 与 [TECHNICAL.md](./docs/TECHNICAL.md)。

## 目标功能

- 会话期间轻量行为信号采集。
- 提取触发：归档 / 空闲超时 / 手动。
- 标签带来源会话、置信度、出现次数、老化衰减。
- 用户管理：编辑 / 删除 / 禁用标签。
- 新会话基底注入：不使用 / 核心基底 / 自定义。
- 场景 Skill 草稿（用户审核后启用）。
- 本地优先存储、敏感信息过滤、单会话豁免。

## 开发安装

```sh
git clone https://github.com/codewyxx/dsh-user-habits.git
cd dsh-user-habits
pnpm install
pnpm run build
dsh plugin --profile web add link:$(pwd)
```

重启 `dsh web`。

## 开发命令

```sh
pnpm run typecheck
pnpm test
pnpm run build
```

## 许可证

Apache-2.0
