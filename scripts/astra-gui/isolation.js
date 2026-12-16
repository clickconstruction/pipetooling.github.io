// Keep preview preferences in memory and isolate them from every saved device preference.
for (const key of ['localStorage', 'sessionStorage']) {
  const values = new Map([
    ['pipetooling_bid_board_map_hidden', '1'],
    ['themeOverride', location.hash === '#dark' ? 'dark' : 'light'],
  ])
  Object.defineProperty(window, key, {
    value: {
      getItem: (k) => values.get(k) ?? null,
      setItem: (k, v) => values.set(k, String(v)),
      removeItem: (k) => values.delete(k),
      clear: () => values.clear(),
      key: (i) => [...values.keys()][i] ?? null,
      get length() {
        return values.size
      },
    },
  })
}
window.open = () => null
document.addEventListener(
  'click',
  (e) => {
    const a = e.target.closest('a')
    if (a && a.href && !a.getAttribute('href').startsWith('#')) e.preventDefault()
  },
  false,
)
// Match the app's connectivity check to this bundled page. Never call a real endpoint.
window.fetch = async (input) => {
  const url = new URL(typeof input === 'string' ? input : input.url || String(input), location.href)
  if (url.pathname.endsWith('/favicon.svg') && url.searchParams.has('signal'))
    return new Response(null, { status: 204 })
  return new Response(null, { status: 503 })
}
Object.defineProperty(navigator, 'clipboard', {
  value: {
    writeText: async () => {
      throw Error('Clipboard disabled for the spike')
    },
  },
})
