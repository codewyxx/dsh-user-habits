# dsh-user-habits

A DeepSeek Harness (DSH) plugin for cross-session user habit extraction.

It extracts **user-level / project-level / scene-level** behavior tags from DSH
sessions, records source sessions and confidence/occurrence counts, lets the
user manage tags in the settings page, and optionally injects a small
"preference summary" when a new session is created.

## Status

Scaffold / MVP in progress. See [PRD](./docs/PRD.md) and
[TECHNICAL.md](./docs/TECHNICAL.md).

## Features (target)

- Lightweight signal collection during sessions.
- Extraction triggers: archive, idle timeout, manual.
- Tags with source session, confidence, occurrence count, decay.
- User management: edit / delete / disable tags.
- New-session base injection: none / core / custom.
- Scene-skill drafts (user-reviewed before enabling).
- Local-first storage, sensitive-data filtering, per-session opt-out.

## Install (development)

```sh
git clone https://github.com/codewyxx/dsh-user-habits.git
cd dsh-user-habits
pnpm install
pnpm run build
dsh plugin --profile web add link:$(pwd)
```

Restart `dsh web`.

## Development

```sh
pnpm run typecheck
pnpm test
pnpm run build
```

## License

Apache-2.0
