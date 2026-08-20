# Security policy

## Supported version

Security fixes are applied to the latest released version. v0.1.0 is tested against DeepSeek Harness 0.1.0-rc.8.

## Reporting a vulnerability

After the GitHub repository is created, report vulnerabilities through GitHub's private vulnerability reporting or security-advisory feature. Do not open a public issue containing private prompts, session exports, API keys, or unreviewed diagnostic logs.

Until a private reporting channel is configured, provide a minimal public reproduction using synthetic data only.

## Data handling

The plugin has no telemetry and does not send network requests. JSONL persistence is disabled by default. When enabled, it stores only the documented `DiagnosticRecordV1` fields.

Although v0.1.0 deliberately excludes prompt and message content, users should still review a diagnostic file before sharing it. Provider and model names, token volumes, timestamps, finding codes, and stable request hashes can reveal operational patterns.
