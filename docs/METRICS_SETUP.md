# Metrics setup

The profile works with the repository-scoped `GITHUB_TOKEN` for public data. To include private and collaborator repositories in the compact overview card, yearly calendar, and anonymized commit index, configure a repository Actions secret named `METRICS_TOKEN`.

For a step-by-step setup, renewal, and verification walkthrough covering both `oWinnieo/oWinnieo` and `oc-workspace/oc-workspace`, see [METRICS_TOKEN_RENEWAL_RUNBOOK.md](./METRICS_TOKEN_RENEWAL_RUNBOOK.md).

Recommended token access:

- Read-only access to repository metadata and contents/commits for every repository that should be counted.
- Read access to the account profile.
- No write permission is required; the workflow uses `GITHUB_TOKEN` separately when committing generated files.

Privacy rules enforced by the scripts:

- `scripts/generate-metrics-card.mjs` aggregates only top-level counts and Top 5 original-repo (non-fork) languages by percentage, never listing private repository names. If `METRICS_TOKEN` is missing or expired (401), it automatically falls back to `GITHUB_TOKEN`.
- `scripts/generate-contribution-index.mjs` links public repositories to their weekly commit views and merges all private repositories into a single `private repo` row.

The workflow generates two visuals:

- `github-metrics.svg`: a compact `960×168` overview card (yearly contributions, repo/PR counts, 14-day activity strip, and Top 5 non-fork languages).
- `github-metrics-calendar.svg`: a standalone full-year commit terrain tucked inside the expandable `<details>` block alongside the 8-week clickable commit index.
