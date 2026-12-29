# `@dradai/dsh-web-restart`

English | [中文](README.zh.md)

A DSH Web plugin that adds a **Restart** item to the account menu between **Feedback** and **Sign out** (or **Sign in** when signed out). Selecting it restarts the DSH Web host process and reloads the page once the new process is ready.

[![DSH](https://img.shields.io/badge/DSH-0.3.0--rc.2%20%7C%200.4.0--rc.1%20%7C%200.4.1--alpha.1-4d6bfe?style=flat-square)](https://github.com/deepseek-ai/deepseek-harness)

## Compatibility

| Item | Value |
|---|---|
| DSH (`engines.dsh`) | `^0.3.0-rc.2 \|\| ^0.4.0-rc.1 \|\| ^0.4.1-alpha.1` |
| Verified DSH | `0.3.0-rc.2`, `0.3.0-rc.5`, `0.4.0-rc.1`, `0.4.0-rc.2`, `0.4.1-alpha.1` |
| Node.js | 24 |

## Installation

Install from GitHub into the `web` profile:

```sh
dsh plugin --profile web add github:DraDai/dsh-web-restart
```

For a local checkout:

```sh
dsh plugin --profile web add /path/to/dsh-web-restart
```

Restart DSH Web after installing, or apply the plugin through Plugin Manager. The account menu shows the item the next time it opens.

## Behavior

- The client adds one `menuitem` row between the localized Feedback and Sign in / Sign out rows. DSH exposes no per-item slot for the account menu, so the plugin attaches to the existing menu DOM instead of replacing the built-in account menu.
- The restart endpoint requires an owner peer and a same-origin `application/json` POST.
- In a systemd user session (`INVOCATION_ID` present), the host runs `systemctl --user --no-block restart <unit>` for the unit named by `/proc/self/cgroup` (for example `dsh-web.service`).
- Otherwise the host starts a detached Node helper that waits for the current process to exit and re-executes the original command with the same arguments, environment and working directory.
- The page shows `正在重启 DSH Web…` / `Restarting DSH Web…`, polls the status endpoint until `bootId` changes, and reloads. If the host does not return within 90 seconds, the page reports the failure.

## HTTP routes

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/dsh-web-restart/status` | Returns `{ ok, bootId, pid, startedAt }` for the current host process. |
| `POST` | `/api/dsh-web-restart/restart` | Schedules the restart and returns `{ ok, bootId, mode }`. Requires `content-type: application/json`. |

Both routes require an owner peer and are registered with `auth: required`.

## Environment variables

| Variable | Purpose |
|---|---|
| `DSH_WEB_RESTART_MODE` | Force `self` or `systemd` when automatic detection is unsuitable. |
| `DSH_WEB_RESTART_SERVICE` | Override the systemd user unit name (for example `dsh-web.service`). |

## Requirements and limitations

- Restarting interrupts running sessions and tasks, just like restarting the service by hand.
- The account-menu item is attached to the existing menu DOM. If a future DSH release changes that menu's structure, update the plugin.
- In self mode, avoid running DSH Web under a second supervisor that also restarts it; the two restarts can race.
- The browser session survives the restart; a fresh profile without an account shows the sign-in notice again after the reload.

## Development

Run the `node:test` suite:

```sh
npm test
```

The plugin has no build step and no runtime npm dependencies. Files: `index.js` (host routes), `restart.js` (restart planning and helper), `client.js` (menu item and reload polling), `locale/` (plugin metadata), `icon.svg`.

## License

MIT
