# dsh-web-restart

A DSH Web plugin that adds a **Restart DSH Web** item to the account menu, between **Feedback** and **Sign out**. Clicking it restarts the DSH Web host and reloads the page when the new process is ready.

## Install

```sh
dsh plugin --profile web add github:DraDai/dsh-web-restart
# or from a local checkout:
dsh plugin --profile web add /path/to/dsh-web-restart
```

Restart DSH Web after installing. The menu item appears the next time the account menu opens.

## How it restarts

- When DSH Web runs as a systemd user service (as on the development host), the plugin runs `systemctl --user --no-block restart <unit>` using the unit named by `/proc/self/cgroup` (for example `dsh-web.service`).
- Otherwise the plugin re-executes the current DSH command (`node <argv...>`) with a detached helper that waits for the old process to exit, then starts the new process with the same arguments, environment and working directory.
- The browser polls the plugin's status endpoint and reloads once the host reports a new process id (`bootId`).

Requirements: DSH `^0.3.0-rc.2` (tested with `0.3.0-rc.2`). The restart endpoint is owner-only and same-origin authenticated.

## Environment overrides

- `DSH_WEB_RESTART_MODE=self|systemd` — force a restart mode when auto-detection is not suitable.
- `DSH_WEB_RESTART_SERVICE=<unit>.service` — override the systemd user unit name.

## Limitations

- The plugin injects its row into the existing account menu popup because that menu has no per-item extension slot in DSH 0.3.0-rc.2. If the account menu structure changes in a future DSH release, the item may stop appearing; update the plugin.
- If DSH Web runs under an external supervisor that already restarts the process, the self mode may race with that supervisor; use the systemd mode (or avoid a second supervisor) in that setup.
- Restarting DSH Web interrupts running sessions and tasks, just like restarting the service manually.

## 中文说明

在账号菜单的「意见反馈」和「退出登录」之间增加「重启 DSH Web」。点击后重启 DSH Web 宿主，新进程就绪后页面自动刷新。

## License

MIT
