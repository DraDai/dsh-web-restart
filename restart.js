/** Restart planning and process launching for the DSH Web host. */
import { spawn } from 'node:child_process'

/** Name a systemd unit from a /proc/self/cgroup file, preferring the innermost non-user unit. */
export function unitNameFromCgroup(text) {
  let unit = null
  for (const line of String(text ?? '').split('\n')) {
    const segments = line.trim().split('/').filter(Boolean)
    for (const segment of segments) {
      if (!segment.endsWith('.service') || segment.startsWith('user@')) continue
      if (/^[A-Za-z0-9_.@-]+\.service$/.test(segment)) unit = segment
    }
  }
  return unit
}

/** Node helper that waits for the exited parent and then re-executes its command. */
export const SELF_RESPAWN_HELPER = [
  "const fs = require('node:fs');",
  "const { spawn } = require('node:child_process');",
  "const pid = Number(process.argv[1]);",
  "const [command, ...args] = process.argv.slice(2);",
  "const hasProc = fs.existsSync('/proc');",
  "function exited() {",
  "  if (!hasProc) {",
  "    try { process.kill(pid, 0); return false } catch { return true }",
  "  }",
  "  try {",
  "    const stat = fs.readFileSync('/proc/' + pid + '/stat', 'utf8');",
  "    const end = stat.lastIndexOf(')');",
  "    return end >= 0 && stat.slice(end + 2, end + 3) === 'Z';",
  "  } catch { return true }",
  "}",
  "function wait() {",
  "  if (!exited()) { setTimeout(wait, 200); return }",
  "  const child = spawn(command, args, { env: process.env, stdio: 'inherit' });",
  "  child.on('error', (error) => { console.error('[dsh-web-restart] respawn failed', error); process.exit(1) });",
  "  child.on('exit', (code) => process.exit(code ?? 0));",
  "}",
  "wait();",
].join('\n')

/**
 * Choose how to restart the current DSH Web process.
 * @param {object} [options]
 * @returns {{ mode: 'systemd' | 'self', command: string, args: string[], cwd: string, env: object, unit?: string }}
 */
export function resolveRestartPlan({
  env = process.env,
  cgroupText = '',
  pid = process.pid,
  argv = process.argv,
  execPath = process.execPath,
  cwd = process.cwd(),
} = {}) {
  const forced = env.DSH_WEB_RESTART_MODE === 'systemd' || env.DSH_WEB_RESTART_MODE === 'self'
    ? env.DSH_WEB_RESTART_MODE : null
  const configuredUnit = typeof env.DSH_WEB_RESTART_SERVICE === 'string' && env.DSH_WEB_RESTART_SERVICE.trim() !== ''
    ? env.DSH_WEB_RESTART_SERVICE.trim() : null
  const detectedUnit = configuredUnit ?? unitNameFromCgroup(cgroupText)
  const systemd = forced === 'systemd'
    || (forced === null && Boolean(env.INVOCATION_ID) && detectedUnit !== null)
  if (systemd) {
    const unit = detectedUnit ?? 'dsh-web.service'
    return {
      mode: 'systemd',
      unit,
      command: 'systemctl',
      args: ['--user', '--no-block', 'restart', unit],
      cwd,
      env,
    }
  }
  return {
    mode: 'self',
    command: execPath,
    args: ['-e', SELF_RESPAWN_HELPER, String(pid), execPath, ...argv.slice(1)],
    cwd,
    env,
  }
}

/** Launch the selected restart mechanism and detach it from this request. */
export function launchRestart(plan, { spawnImpl = spawn } = {}) {
  const child = spawnImpl(plan.command, plan.args, {
    cwd: plan.cwd,
    env: plan.env,
    detached: true,
    stdio: plan.mode === 'self' ? 'inherit' : 'ignore',
  })
  child.on('error', (error) => {
    console.error(`[dsh-web-restart] failed to start ${plan.command}:`, error)
  })
  child.unref()
  return child
}
