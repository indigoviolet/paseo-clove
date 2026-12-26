Clove worktree manager for Paseo.

This plugin delegates Paseo worktree creation and removal to Clove for repositories that have a Clove golden image initialized. Repositories without a Clove golden image fall back to Paseo's built-in Git worktree flow automatically.

## How it works

When Paseo creates a worktree workspace (`branch-off` or `checkout-branch`), the plugin checks `clove status --json` for the source repository. If a golden image is present, it runs `clove new --no-fetch --no-cd --json` to provision a copy-on-write clone with pre-warmed dependencies and returns the clone path to Paseo. On workspace archive or rollback, the plugin matches the path against `clove list --fast --json` and runs `clove remove --keep-branch --keep-forks --json`.

## Requirements

- Paseo 0.22.4 or later
- Clove installed on the daemon host (resolved from `PASEO_CLOVE_BIN`, `~/.local/share/mise/shims/clove`, or `PATH`)
- Target repository initialized with `clove init`
