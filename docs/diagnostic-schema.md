# Diagnostic record schema v1

Each JSONL line is one `DiagnosticRecordV1`. The schema is append-only within v1: consumers should ignore unknown fields and use `schemaVersion` to select a decoder.

## Identity and ordering

- `timestamp`: ISO-8601 time copied from the Harness event envelope.
- `sessionId`: raw session ID or, by default, `sha256:` plus a 16-hex-character label.
- `eventSeq`: authoritative Harness event sequence for the usage source.
- `turn` and `step`: model-call position in the session.
- `usageSource`: `assistant-message` for a successful assembled call, or `usage-chunk` for a usage-only attempt finalized without an authoritative assistant message.

## Token accounting

- `uncachedInputTokens`: Harness `inputTokens`; cache reads are not included.
- `cacheReadTokens`: omitted when the provider did not report the field.
- `cacheWriteTokens`: omitted when the provider did not report the field.
- `outputTokens`: provider-reported output tokens.
- `reasoningTokens`: optional informational subset of output; never added to totals again.
- `cacheMetricsReported`: true when at least one cache field is present.
- `cacheHitRate`: omitted when cache fields are unreported or total input is zero.

## Request envelope

`envelope` contains only metadata and SHA-256 hashes:

- `headerHash`: complete request-header hash.
- `systemHash` and `systemBytes`: system-prompt identity and UTF-8 size.
- `toolsHash`: exact ordered tool-catalog hash.
- `toolsSemanticHash`: tool-catalog hash after deterministic sorting; used to distinguish order-only changes.
- `toolOrderHash`: hash of the ordered tool-name list.
- `toolCount`: number of tools.
- `configHash`: call config plus adapter-default marker hash.
- `headerSeq` and `headerReason`: source request-header metadata.

The source strings used to produce these hashes are discarded immediately and never enter the record or reporter.
