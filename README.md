# paseo-clove

Paseo worktree manager plugin for [Clove](https://clove.fast) copy-on-write Git worktrees.

## Behavior

- **Clove-initialized repos** (`clove status --json` reports an active golden image): Paseo delegates `branch-off` and `checkout-branch` worktree creation to `clove new`, and workspace archive/rollback removal to `clove remove --keep-branch --keep-forks`.
- **Other repos**: Returns `undefined` so Paseo falls back to built-in `git worktree add` / `git worktree remove`.
- **Untrusted worktrees**: Passes `--no-setup` on create and `--no-teardown` on remove.

## Development

```bash
npm install
npm run typecheck
paseo plugin install /path/to/paseo-clove
paseo plugin reload clove
```
