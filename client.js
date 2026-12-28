window.__ModuleLoader__.load({
  id: 'dsh-web-restart',
  factory() {
    const NS = 'dsh-web-restart'
    const STATUS_PATH = '/api/dsh-web-restart/status'
    const RESTART_PATH = '/api/dsh-web-restart/restart'
    const ITEM_ATTR = 'data-dsh-web-restart-item'
    const STYLE_ID = 'dsh-web-restart-style'
    const TOAST_ID = 'dsh-web-restart-toast'
    const POLL_INTERVAL_MS = 450
    const RESTART_TIMEOUT_MS = 90_000
    const dictionaries = {
      zh: {
        menuLabel: '重启 DSH Web',
        restarting: '正在重启 DSH Web…',
        restartFailed: '重启失败，请稍后重试',
      },
      en: {
        menuLabel: 'Restart DSH Web',
        restarting: 'Restarting DSH Web…',
        restartFailed: 'Restart failed. Please try again.',
      },
    }
    const CSS = [
      '.dsh-web-restart-row { position: relative; }',
      '.dsh-web-restart-item { display: flex; align-items: center; gap: 6px; width: 100%; min-height: var(--dsh-menu-row-height, 34px); padding: 6px 8px; border: none; border-radius: var(--dsw-radius-md, 8px); background: transparent; cursor: pointer; font-family: inherit; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-primary, inherit); text-align: left; }',
      '@media (hover: hover) { .dsh-web-restart-item:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); } }',
      '.dsh-web-restart-item:focus-visible { background: var(--dsw-alias-interactive-bg-hover); outline: none; }',
      '.dsh-web-restart-item:disabled { opacity: 0.4; cursor: not-allowed; }',
      '.dsh-web-restart-icon { display: inline-flex; flex: none; width: 14px; height: 14px; align-items: center; justify-content: center; color: var(--dsw-alias-menu-icon, var(--dsw-alias-label-secondary, currentColor)); }',
      '.dsh-web-restart-icon svg { display: block; width: 14px; height: 14px; }',
      '.dsh-web-restart-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.dsh-web-restart-toast { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 2000; max-width: min(420px, calc(100vw - 32px)); box-sizing: border-box; padding: 10px 16px; border: 0.5px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.3)); border-radius: var(--dsw-radius-md, 8px); background: var(--dsw-alias-bg-base, #fff); color: var(--dsw-alias-label-primary, inherit); box-shadow: var(--dsw-elevation-prominent, 0 4px 16px rgba(0,0,0,0.2)); font-size: 13px; line-height: 20px; text-align: center; pointer-events: none; }',
      '.dsh-web-restart-toast[data-tone="error"] { color: var(--dsw-alias-state-error-primary, #d33); }',
    ].join('\n')
    const RESTART_ICON = [
      '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">',
      '<path d="M13.2 6.1A5.6 5.6 0 1 0 13.4 9.8"/>',
      '<path d="M13.2 2.8v3.4H9.8"/>',
      '</svg>',
    ].join('')

    const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms))
    const normalize = (value) => String(value ?? '').replace(/\s+/g, ' ').trim()

    function ensureStyle() {
      if (document.getElementById(STYLE_ID)) return
      const style = document.createElement('style')
      style.id = STYLE_ID
      style.textContent = CSS
      document.head.appendChild(style)
    }

    function removeToast() {
      document.getElementById(TOAST_ID)?.remove()
    }

    function showToast(message, error = false) {
      let toast = document.getElementById(TOAST_ID)
      if (!toast) {
        toast = document.createElement('div')
        toast.id = TOAST_ID
        toast.className = 'dsh-web-restart-toast'
        toast.setAttribute('role', 'status')
        toast.setAttribute('aria-live', 'polite')
        document.body.appendChild(toast)
      }
      toast.dataset.tone = error ? 'error' : 'info'
      toast.textContent = message
      return toast
    }

    function createMenuRow(label) {
      const row = document.createElement('div')
      row.className = 'dsh-web-restart-row'
      row.setAttribute(ITEM_ATTR, '')
      const button = document.createElement('button')
      button.type = 'button'
      button.setAttribute('role', 'menuitem')
      button.className = 'dsh-web-restart-item'
      const icon = document.createElement('span')
      icon.className = 'dsh-web-restart-icon'
      icon.setAttribute('aria-hidden', 'true')
      icon.innerHTML = RESTART_ICON
      const text = document.createElement('span')
      text.className = 'dsh-web-restart-label'
      text.textContent = label
      button.append(icon, text)
      row.appendChild(button)
      return { row, button }
    }

    function rowOf(button, menu) {
      let node = button
      while (node.parentElement && node.parentElement !== menu) {
        if (node.parentElement.getAttribute('role') === 'presentation') return node
        node = node.parentElement
      }
      return node
    }

    function closeMenu() {
      document.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Escape', code: 'Escape', bubbles: true, cancelable: true,
      }))
    }

    return {
      inject: ['locale'],
      apply(ctx) {
        if (typeof window === 'undefined' || typeof document === 'undefined') return
        ctx.effect(() => ctx.locale.register(NS, dictionaries), 'dsh-web-restart: dictionaries')
        const t = ctx.locale.bind(NS)
        const accountT = ctx.locale.bind('settings.account')

        ctx.effect(() => {
          ensureStyle()
          let disposed = false
          let scanTimer = null
          let toastTimer = null
          let restarting = false

          async function triggerRestart(button) {
            if (restarting) return
            restarting = true
            button.disabled = true
            closeMenu()
            showToast(t('restarting'))
            let previousBootId = null
            try {
              const response = await fetch(RESTART_PATH, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: '{}',
                credentials: 'same-origin',
                cache: 'no-store',
              })
              if (!response.ok) throw new Error(`restart request failed: HTTP ${response.status}`)
              const payload = await response.json()
              if (!payload || typeof payload.bootId !== 'string') throw new Error('restart response missing bootId')
              previousBootId = payload.bootId
            } catch (error) {
              console.error('[dsh-web-restart] restart request failed', error)
              showToast(t('restartFailed'), true)
              restarting = false
              button.disabled = false
              clearTimeout(toastTimer)
              toastTimer = setTimeout(removeToast, 5000)
              return
            }
            const deadline = Date.now() + RESTART_TIMEOUT_MS
            while (!disposed && Date.now() < deadline) {
              await sleep(POLL_INTERVAL_MS)
              if (disposed) return
              try {
                const response = await fetch(STATUS_PATH, {
                  headers: { accept: 'application/json' },
                  credentials: 'same-origin',
                  cache: 'no-store',
                })
                if (!response.ok) continue
                const payload = await response.json()
                if (payload && typeof payload.bootId === 'string' && payload.bootId !== previousBootId) {
                  window.location.reload()
                  return
                }
              } catch {
                // The host is restarting; keep polling until it answers again.
              }
            }
            if (disposed) return
            showToast(t('restartFailed'), true)
            restarting = false
            toastTimer = setTimeout(removeToast, 5000)
          }

          function scan() {
            if (disposed) return
            const contactLabel = normalize(accountT('contactUs'))
            if (contactLabel === '' || contactLabel === 'contactUs') return
            const signLabels = new Set([normalize(accountT('signOut')), normalize(accountT('signIn'))])
            for (const menu of document.querySelectorAll('[role="menu"]')) {
              if (!(menu instanceof HTMLElement)) continue
              if (menu.querySelector(`[${ITEM_ATTR}]`)) continue
              const buttons = Array.from(menu.querySelectorAll('button[role="menuitem"]'))
              if (buttons.length < 2) continue
              const last = buttons[buttons.length - 1]
              const labels = buttons.map(button => normalize(button.textContent))
              if (!signLabels.has(normalize(last.textContent)) || !labels.includes(contactLabel)) continue
              const row = rowOf(last, menu)
              if (!row.parentElement) continue
              const { row: newRow, button } = createMenuRow(t('menuLabel'))
              button.addEventListener('click', (event) => {
                event.preventDefault()
                event.stopPropagation()
                void triggerRestart(button)
              })
              row.parentElement.insertBefore(newRow, row)
            }
          }

          function scheduleScan() {
            if (disposed || scanTimer !== null) return
            scanTimer = setTimeout(() => {
              scanTimer = null
              scan()
            }, 0)
          }

          const observer = new MutationObserver(scheduleScan)
          observer.observe(document.documentElement, { childList: true, subtree: true })
          if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', scheduleScan, { once: true })
          }
          scheduleScan()

          return () => {
            disposed = true
            observer.disconnect()
            if (scanTimer !== null) clearTimeout(scanTimer)
            clearTimeout(toastTimer)
            for (const item of document.querySelectorAll(`[${ITEM_ATTR}]`)) item.remove()
            removeToast()
            document.getElementById(STYLE_ID)?.remove()
          }
        }, 'dsh-web-restart: account menu item')
      },
    }
  },
})
