import assert from 'node:assert/strict'
import test from 'node:test'
import { SELF_RESPAWN_HELPER, launchRestart, resolveRestartPlan, unitNameFromCgroup } from '../restart.js'

test('unitNameFromCgroup picks the innermost non-user service unit', () => {
  const cgroup = '0::/user.slice/user-1000.slice/user@1000.service/app.slice/dsh-web.service\n'
  assert.equal(unitNameFromCgroup(cgroup), 'dsh-web.service')
})

test('unitNameFromCgroup returns null without a usable unit', () => {
  assert.equal(unitNameFromCgroup(''), null)
  assert.equal(unitNameFromCgroup('0::/user.slice/user-1000.slice/user@1000.service\n'), null)
})

test('systemd mode is detected from INVOCATION_ID plus the cgroup unit', () => {
  const plan = resolveRestartPlan({
    env: { INVOCATION_ID: 'inv' },
    cgroupText: '0::/user.slice/user-1000.slice/user@1000.service/app.slice/dsh-web.service\n',
    pid: 42,
    argv: ['/usr/bin/node', '/opt/dsh/bin.js', 'web', '--port', '8080'],
    execPath: '/usr/bin/node',
    cwd: '/home/demo',
  })
  assert.equal(plan.mode, 'systemd')
  assert.equal(plan.unit, 'dsh-web.service')
  assert.equal(plan.command, 'systemctl')
  assert.deepEqual(plan.args, ['--user', '--no-block', 'restart', 'dsh-web.service'])
})

test('self mode preserves the original executable and arguments', () => {
  const plan = resolveRestartPlan({
    env: {},
    cgroupText: '',
    pid: 42,
    argv: ['/usr/bin/node', '/opt/dsh/bin.js', 'web', '--port', '8080', '--no-open'],
    execPath: '/usr/bin/node',
    cwd: '/home/demo',
  })
  assert.equal(plan.mode, 'self')
  assert.equal(plan.command, '/usr/bin/node')
  assert.deepEqual(plan.args, [
    '-e', SELF_RESPAWN_HELPER, '42', '/usr/bin/node', '/opt/dsh/bin.js', 'web', '--port', '8080', '--no-open',
  ])
})

test('explicit mode and service overrides are honored', () => {
  const forcedSystemd = resolveRestartPlan({
    env: { DSH_WEB_RESTART_MODE: 'systemd', DSH_WEB_RESTART_SERVICE: 'my-web.service' },
    cgroupText: '',
  })
  assert.equal(forcedSystemd.mode, 'systemd')
  assert.equal(forcedSystemd.unit, 'my-web.service')
  const forcedSelf = resolveRestartPlan({
    env: { INVOCATION_ID: 'inv', DSH_WEB_RESTART_MODE: 'self' },
    cgroupText: '0::/user.slice/user-1000.slice/user@1000.service/app.slice/dsh-web.service\n',
  })
  assert.equal(forcedSelf.mode, 'self')
})

test('self and systemd launches detach the child', () => {
  const calls = []
  const spawnImpl = (command, args, options) => {
    calls.push({ command, args, options })
    return { on() {}, unref() {} }
  }
  launchRestart({ mode: 'self', command: '/usr/bin/node', args: ['-e', 'x'], cwd: '/tmp', env: { A: '1' } }, { spawnImpl })
  launchRestart({ mode: 'systemd', command: 'systemctl', args: ['--user', '--no-block', 'restart', 'dsh-web.service'], cwd: '/tmp', env: { A: '1' } }, { spawnImpl })
  assert.equal(calls.length, 2)
  assert.equal(calls[0].options.detached, true)
  assert.equal(calls[0].options.stdio, 'inherit')
  assert.equal(calls[1].options.detached, true)
  assert.equal(calls[1].options.stdio, 'ignore')
})
