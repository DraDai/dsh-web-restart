# `@dradai/dsh-web-restart`

[English](README.md) | 中文

一个 DSH Web 插件，在账号菜单的「意见反馈」和「退出登录」（未登录时为「登录」）之间增加「重启」菜单项。点击后重启 DSH Web 宿主进程，新进程就绪后自动刷新页面。

[![DSH](https://img.shields.io/badge/DSH-0.3.0--rc.2%20%7C%200.4.0--rc.1%20%7C%200.4.1--alpha.1-4d6bfe?style=flat-square)](https://github.com/deepseek-ai/deepseek-harness)

## 兼容性

| 项目 | 值 |
|---|---|
| DSH（`engines.dsh`） | `^0.3.0-rc.2 \|\| ^0.4.0-rc.1 \|\| ^0.4.1-alpha.1` |
| 已验证 DSH | `0.3.0-rc.2`、`0.3.0-rc.5`、`0.4.0-rc.1`、`0.4.0-rc.2`、`0.4.1-alpha.1` |
| Node.js | 24 |

## 安装

从 GitHub 安装进 `web` profile：

```sh
dsh plugin --profile web add github:DraDai/dsh-web-restart
```

使用本地目录：

```sh
dsh plugin --profile web add /path/to/dsh-web-restart
```

安装后重启 DSH Web，或通过插件管理器启用。下次打开账号菜单时会显示该菜单项。

## 行为

- 客户端在本地化的「意见反馈」和「登录 / 退出登录」之间增加一行 `menuitem`。DSH 没有账号菜单单项插槽，因此插件附加到现有菜单 DOM，而不是替换内置账号菜单。
- 重启接口要求 owner Peer 和同源的 `application/json` POST。
- 在 systemd 用户会话中（存在 `INVOCATION_ID`），宿主按 `/proc/self/cgroup` 识别的单元（例如 `dsh-web.service`）执行 `systemctl --user --no-block restart <unit>`。
- 否则宿主启动一个分离的 Node helper，等待当前进程退出，再以相同的参数、环境变量和工作目录重新执行原命令。
- 页面显示「正在重启 DSH Web…」，轮询状态接口直到 `bootId` 变化后刷新；90 秒内未恢复则提示失败。

## HTTP 路由

| 方法 | 路径 | 用途 |
|---|---|---|
| `GET` | `/api/dsh-web-restart/status` | 返回当前宿主进程的 `{ ok, bootId, pid, startedAt }`。 |
| `POST` | `/api/dsh-web-restart/restart` | 安排重启并返回 `{ ok, bootId, mode }`，要求 `content-type: application/json`。 |

两条路由都要求 owner Peer，并声明 `auth: required`。

## 环境变量

| 变量 | 用途 |
|---|---|
| `DSH_WEB_RESTART_MODE` | 自动识别不适用时强制 `self` 或 `systemd`。 |
| `DSH_WEB_RESTART_SERVICE` | 覆盖 systemd 用户单元名（例如 `dsh-web.service`）。 |

## 要求与限制

- 重启会中断正在运行的会话和任务，与手动重启服务相同。
- 菜单项附加在现有账号菜单 DOM 上；未来 DSH 版本若调整菜单结构，需要更新插件。
- 自重拉模式不要同时套用另一个会自动重启 DSH Web 的 supervisor，否则可能发生重启竞争。
- 浏览器登录态在重启后保留；无账号的全新 profile 刷新后仍会显示「开始使用」提示。

## 开发

运行 `node:test` 测试：

```sh
npm test
```

插件没有构建步骤，也没有运行时 npm 依赖。文件：`index.js`（宿主路由）、`restart.js`（重启规划与 helper）、`client.js`（菜单项与刷新轮询）、`locale/`（插件元数据）、`icon.svg`。

## 许可

MIT
