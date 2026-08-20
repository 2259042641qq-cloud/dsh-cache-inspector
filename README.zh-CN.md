# dsh-cache-inspector

一个面向 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的隐私优先、只读缓存诊断插件。

它监听 Harness 会话事件，统计模型提供商返回的缓存 Token，并检查命中率变化是否与 system prompt、工具目录或模型配置变化同时发生。插件不会修改提示词、消息、工具或模型请求，也不局限于 RP 场景。

[English](README.md)

## v0.1.0 可以做什么

- 记录每次模型调用的未缓存输入、缓存读取、缓存写入和输出 Token。
- 计算单次调用和整个会话的缓存命中率。
- 为 system prompt、工具目录和模型配置生成 SHA-256 指纹。
- 识别 system prompt、工具 schema、工具顺序、提供商、模型和配置变化。
- API 没有返回缓存字段时显示“未报告”，不会误当成零命中。
- 以 `assistant/message` 为成功调用的权威统计，同时覆盖只有 usage chunk 的中断调用，避免重复计数。
- 隔离并行会话的数据。
- 提供不会进入模型工具列表的 `/cache` 和 `/cache last` 命令。
- 可选将纯元数据诊断记录追加到本地 JSONL 文件。

诊断项表示时间上的关联，不代表已经证明因果。例如 `SYSTEM_PROMPT_CHANGED` 只说明本次统计前请求结构发生了变化，不能单独证明它导致了命中率变化。

## 隐私保证

诊断记录只包含哈希、字节数、Token 数、模型路由信息和诊断代码。

插件绝不保存：

- 用户消息和模型回复；
- system prompt 原文；
- 工具参数和工具结果；
- 工具描述和 JSON schema 原文；
- API Key；
- 工作区路径。

会话 ID 默认经过哈希处理。插件没有遥测功能，不会主动发起网络请求，JSONL 落盘默认关闭。

## 兼容范围

v0.1.0 已针对以下版本开发和测试：

- DeepSeek Harness `0.1.0-rc.8`；
- `@deepseek-ai/cordis` `4.0.1`；
- Node.js `22.19.0` 和 Node.js `24`。

Harness 目前仍是开发预览版。项目有意采用较窄的依赖范围，让不兼容更新尽早暴露，而不是静默产生错误统计。

## 安装

### 从本地项目安装

在本项目的上一级目录运行：

```sh
dsh plugin --profile demo add ./dsh-cache-inspector
dsh --profile demo --dump-config
dsh --profile demo
```

### 从发布包安装

先制作安装包：

```sh
pnpm install --frozen-lockfile
pnpm pack
```

再将生成的文件安装进 Harness profile：

```sh
dsh plugin --profile demo add ./dsh-cache-inspector-0.1.0.tgz
dsh --profile demo --dump-config
dsh --profile demo
```

`.tgz` 已包含构建后的 JavaScript，不需要授权安装时构建。

### 从 GitHub 源码安装

```sh
dsh plugin --profile demo add github:<你的账号>/dsh-cache-inspector#<commit>
```

Git 安装会运行项目的 `prepare` 构建。pnpm 10 及以上版本要求用户在 profile 的 `pnpm-workspace.yaml` 中显式允许构建。建议锁定已经检查过的 commit，并按照 pnpm 打印的准确 `allowBuilds` 条目进行授权。

## 使用

正常进行几轮 Harness 对话，然后输入：

```text
/cache
```

它会显示累计调用次数、输入 Token 分类、输出 Token 和总命中率。查看最后一次采样：

```text
/cache last
```

它们是面向用户的命令，不是模型工具，因此不会改变正在诊断的工具列表或缓存前缀。

## 配置

可以在 profile 的 `cordis.patch.yml` 中覆盖插件行：

```yaml
- insert:
    - id: cache-inspector
      name: dsh-cache-inspector
      config:
        consoleSummary: true
        persistJsonl: false
        outputPath: ./cache-diagnostics.jsonl
        warnBelowHitRate: 0.5
        warnOnDropPercentagePoints: 0.2
        minimumInputTokens: 500
        redactSessionId: true
        reportEveryCalls: 1
        maxRecordsPerSession: 1000
```

主要配置说明：

- `persistJsonl`：默认 `false`，只有主动开启才会写文件。
- `warnBelowHitRate`：低命中率警告阈值，默认 `0.5`。
- `warnOnDropPercentagePoints`：同一模型相邻采样下降阈值，默认 `0.2`。
- `minimumInputTokens`：过小请求不触发低命中警告，默认 `500`。
- `redactSessionId`：默认使用 SHA-256 缩写代替原会话 ID。
- `maxRecordsPerSession`：保留的详细采样上限；累计统计不受影响。

## 命中率计算

Harness 的 Token 分类互不重叠，插件使用：

```text
缓存读取 Token
──────────────────────────────────────────────
未缓存输入 Token + 缓存读取 Token + 缓存写入 Token
```

DeepSeek 不单独返回缓存写入 Token，因此会自然简化为“缓存读取 /（未缓存输入 + 缓存读取）”。如果提供商完全不返回缓存字段，结果是“未报告”，而不是 0%。

## 当前限制

- 是否能取得缓存统计取决于模型提供商和 Harness 适配器。
- 指纹能说明哪部分发生变化，但不能直接证明变化原因。
- 初版不估算精确的最长可复用前缀。
- 初版没有 Web UI、费用计算和自动优化功能。
- 恢复旧会话时会重建内存累计值，但不会把旧记录重复写入新的 JSONL 文件。
- 卸载插件不会删除用户主动启用后产生的 JSONL 文件。

## 开发检查

```sh
pnpm install
pnpm run check
pnpm pack --dry-run
```

测试范围包括命中率计算、缓存字段缺失、零分母、稳定指纹、工具重排、模型切换、命中率下降、usage 去重、中断调用、历史重建、会话隔离和 JSONL 输出。

详细字段见[诊断记录格式](docs/diagnostic-schema.md)。

## 许可证

MIT
