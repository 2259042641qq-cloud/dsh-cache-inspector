# dsh-cache-inspector

Privacy-first cache diagnostics for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness).

`dsh-cache-inspector` observes the Harness session event stream, measures provider-reported cache usage, and correlates hit-rate changes with request-envelope changes. It is read-only: it does not modify prompts, messages, tools, or model requests.

[简体中文](README.zh-CN.md)

## What v0.1.0 does

- Records uncached input, cache reads, cache writes, and output tokens per model call.
- Calculates per-call and per-session cache hit rates.
- Fingerprints the system prompt, ordered tool catalog, and model configuration.
- Detects system-prompt, tool-schema, tool-order, provider, model, and config changes.
- Reports missing cache metrics without treating them as zero.
- Handles successful calls from `assistant/message` and usage-only interrupted attempts from `assistant/chunk` without double-counting.
- Keeps interleaved sessions isolated.
- Provides `/cache` and `/cache last` as human commands, not model tools.
- Optionally appends metadata-only JSONL records to a local file.

The plugin reports temporal correlations, not proven causes. A finding such as `SYSTEM_PROMPT_CHANGED` means that the request envelope changed before the sample; it does not prove that the change caused the cache result.

## Privacy model

The diagnostic record contains only hashes, byte counts, token counts, model routing metadata, and finding codes.

It never stores:

- user messages or model responses;
- system-prompt text;
- tool arguments or results;
- tool descriptions or JSON schemas;
- API keys;
- workspace paths.

Session IDs are hashed by default. The plugin has no telemetry and makes no network requests. JSONL persistence is disabled by default.

## Compatibility

v0.1.0 is tested against:

- DeepSeek Harness `0.1.0-rc.8`;
- `@deepseek-ai/cordis` `4.0.1`;
- Node.js `22.19.0` and Node.js `24`.

Harness is currently a developer preview. This package intentionally uses a narrow peer-dependency range so incompatible Harness changes fail visibly.

## Install

### Local checkout

From the parent directory of this project:

```sh
dsh plugin --profile demo add ./dsh-cache-inspector
dsh --profile demo --dump-config
dsh --profile demo
```

### Release tarball

Build the tarball:

```sh
pnpm install --frozen-lockfile
pnpm pack
```

Then install the generated package into a Harness profile:

```sh
dsh plugin --profile demo add ./dsh-cache-inspector-0.1.0.tgz
dsh --profile demo --dump-config
dsh --profile demo
```

The tarball includes prebuilt JavaScript and does not need an install-time build permission.

### GitHub source install

```sh
dsh plugin --profile demo add github:<owner>/dsh-cache-inspector#<commit>
```

Git installations run the package's `prepare` build. pnpm 10 and later require the user to allow that build explicitly in the profile's `pnpm-workspace.yaml`. Pin a reviewed commit and follow the exact `allowBuilds` entry printed by pnpm.

## Use

Run a normal Harness conversation, then enter:

```text
/cache
```

This shows cumulative calls, input buckets, output tokens, and aggregate hit rate. To inspect the latest sample:

```text
/cache last
```

Because these are human commands, they do not enter the model-visible tool catalog and do not change the cache key being diagnosed.

Terminal summaries look like:

```text
[cache-inspector] session=sha256:1a2b... turn=2 step=1 model=deepseek-official/deepseek-chat uncached=320 read=7680 write=unreported hit=96.0% findings=none
```

## Configure

Override the installed row in the profile's `cordis.patch.yml`:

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

| Setting | Default | Meaning |
|---|---:|---|
| `enabled` | `true` | Enable all collection and reporting. |
| `consoleSummary` | `true` | Log compact live summaries. |
| `persistJsonl` | `false` | Append sanitized records to `outputPath`. |
| `outputPath` | `./cache-diagnostics.jsonl` | Local JSONL destination, resolved from the process directory. |
| `warnBelowHitRate` | `0.5` | Low-hit warning threshold from 0 to 1. |
| `warnOnDropPercentagePoints` | `0.2` | Comparable-call drop threshold from 0 to 1. |
| `minimumInputTokens` | `500` | Ignore small calls for low-hit warnings. |
| `redactSessionId` | `true` | Replace session IDs with a short SHA-256 label. |
| `reportEveryCalls` | `1` | Log one live summary every N calls. |
| `maxRecordsPerSession` | `1000` | Cap detailed in-memory samples; totals remain cumulative. |

## Hit-rate definition

Harness token buckets are disjoint. This plugin calculates:

```text
cacheReadTokens
────────────────────────────────────────────────────────────
uncachedInputTokens + cacheReadTokens + cacheWriteTokens
```

For DeepSeek, cache writes are not separately reported, so this becomes `cache read / (uncached input + cache read)`.

If neither cache field is present, the result is `unreported`, not zero.

## Finding codes

| Code | Meaning |
|---|---|
| `COLD_START` | First observed call in the session baseline. |
| `PROVIDER_CHANGED` | Provider route changed. |
| `MODEL_CHANGED` | Model changed. |
| `CONFIG_CHANGED` | Call configuration or adapter-default markers changed. |
| `SYSTEM_PROMPT_CHANGED` | System-prompt hash changed. |
| `TOOLS_CHANGED` | Tool schemas or membership changed. |
| `TOOL_ORDER_CHANGED` | The same tool schemas appeared in a different order. |
| `CACHE_METRICS_UNREPORTED` | The provider supplied no cache counters. |
| `CACHE_HIT_RATE_LOW` | Hit rate is below the configured threshold. |
| `CACHE_HIT_RATE_DROPPED` | Hit rate fell by the configured amount on the same provider/model. |

## Limitations

- Cache counters depend on the selected provider adapter.
- A hash change identifies what changed, not why it changed.
- v0.1.0 does not estimate the exact longest reusable prefix.
- v0.1.0 has no Web UI, cost model, or automatic optimizer.
- Historical session events are folded into in-memory totals on resume, but old samples are not appended to a new JSONL file again.
- Removing the plugin does not delete a JSONL file the user explicitly enabled.

## Develop

```sh
pnpm install
pnpm run check
pnpm pack --dry-run
```

The test suite covers cache arithmetic, missing metrics, zero denominators, stable fingerprints, tool reordering, model changes, hit-rate drops, usage de-duplication, interrupted usage, historical folding, session isolation, and JSONL output.

See [the diagnostic schema](docs/diagnostic-schema.md) for the stable v1 record contract.

## License

MIT
