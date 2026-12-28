/** Host half of dsh-web-restart: owner-only status and restart routes. */
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { launchRestart, resolveRestartPlan } from './restart.js'

export const name = 'dsh-web-restart'
export const inject = ['webServer']

const STATUS_PATH = '/api/dsh-web-restart/status'
const RESTART_PATH = '/api/dsh-web-restart/restart'
const MAX_BODY_BYTES = 64 * 1024
const RESTART_DELAY_MS = 300
const BOOT_ID = randomUUID()
const STARTED_AT = new Date().toISOString()

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

function methodNotAllowed(res, allow) {
  res.setHeader('allow', allow)
  sendJson(res, 405, { code: 'method-not-allowed', message: `use ${allow}` })
}

function requireOwner(peer, res) {
  if (peer?.principal?.kind === 'owner') return true
  sendJson(res, 403, { code: 'forbidden', message: 'owner access required' })
  return false
}

async function drainBody(req, limit) {
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > limit) {
      const error = new Error('request body too large')
      error.code = 'BODY_TOO_LARGE'
      throw error
    }
  }
}

function readCgroupText() {
  try {
    return readFileSync('/proc/self/cgroup', 'utf8')
  } catch {
    return ''
  }
}

export function apply(ctx) {
  let restartScheduled = false

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    auth: 'required',
    path: STATUS_PATH,
    handler: (req, res, peer) => {
      if (!requireOwner(peer, res)) return
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        methodNotAllowed(res, 'GET, HEAD')
        return
      }
      const body = JSON.stringify({ ok: true, bootId: BOOT_ID, pid: process.pid, startedAt: STARTED_AT })
      res.statusCode = 200
      res.setHeader('content-type', 'application/json; charset=utf-8')
      res.setHeader('cache-control', 'no-store')
      if (req.method === 'HEAD') res.end()
      else res.end(body)
    },
  }), `dsh-web-restart: GET ${STATUS_PATH}`)

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    auth: 'required',
    path: RESTART_PATH,
    handler: async (req, res, peer) => {
      if (!requireOwner(peer, res)) return
      if (req.method !== 'POST') {
        methodNotAllowed(res, 'POST')
        return
      }
      const essence = String(req.headers['content-type'] ?? '').split(';', 1)[0].trim().toLowerCase()
      if (essence !== 'application/json') {
        sendJson(res, 415, { code: 'unsupported-media-type', message: 'content-type must be application/json' })
        return
      }
      try {
        await drainBody(req, MAX_BODY_BYTES)
      } catch (error) {
        if (error?.code === 'BODY_TOO_LARGE') {
          sendJson(res, 413, { code: 'payload-too-large', message: 'request body too large' })
        } else {
          sendJson(res, 400, { code: 'bad-request', message: 'could not read request body' })
        }
        return
      }
      if (restartScheduled) {
        sendJson(res, 202, { ok: true, bootId: BOOT_ID, mode: 'pending', alreadyScheduled: true })
        return
      }
      let plan
      try {
        plan = resolveRestartPlan({ cgroupText: readCgroupText() })
      } catch (error) {
        console.error('[dsh-web-restart] could not plan restart:', error)
        sendJson(res, 500, { code: 'restart-plan-failed', message: 'could not plan restart' })
        return
      }
      restartScheduled = true
      sendJson(res, 202, { ok: true, bootId: BOOT_ID, mode: plan.mode })
      setTimeout(() => {
        try {
          launchRestart(plan)
          if (plan.mode === 'self') setTimeout(() => process.exit(0), 150)
        } catch (error) {
          restartScheduled = false
          console.error('[dsh-web-restart] restart failed:', error)
        }
      }, RESTART_DELAY_MS)
    },
  }), `dsh-web-restart: POST ${RESTART_PATH}`)
}
