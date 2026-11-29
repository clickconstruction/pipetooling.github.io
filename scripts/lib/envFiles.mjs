/**
 * Reads Vite's env files the way Vite layers them, for a script that runs on bare Node (finding 468).
 * Plain JS with no dependencies. src/lib/envFiles.test.ts pins it.
 *
 * Vite reads `.env` and then `.env.local` over it, so a checkout may keep the project's address and its public key
 * in `.env` and a secret in `.env.local`. A script that read `.env.local` alone stopped on such a checkout.
 */

/** One env file's text as name → value. A comment, a blank line and a line with no `=` are skipped; quotes come off. */
export function parseEnvText(text) {
  const out = {}
  for (const raw of String(text).split('\n')) {
    const line = raw.trim()
    if (!line || line.startsWith('#') || !line.includes('=')) continue
    const at = line.indexOf('=')
    const key = line.slice(0, at).trim()
    if (!key) continue
    out[key] = line
      .slice(at + 1)
      .trim()
      .replace(/^["']|["']$/g, '')
  }
  return out
}

/** Several files' texts as one env, a later text winning over an earlier one. An empty value never hides a set one. */
export function mergeEnvTexts(texts) {
  const out = {}
  for (const text of texts) {
    for (const [key, value] of Object.entries(parseEnvText(text))) {
      if (value === '' && out[key]) continue
      out[key] = value
    }
  }
  return out
}

/**
 * The files to read, least specific first, so the last one wins: the main checkout's `.env` and `.env.local` (only
 * when `root` is a worktree under `.claude/worktrees/`), then the checkout's own `.env` and `.env.local`.
 */
export function envFileOrder(root, mainCheckout) {
  const own = [`${root}/.env`, `${root}/.env.local`]
  if (!mainCheckout || mainCheckout === root) return own
  return [`${mainCheckout}/.env`, `${mainCheckout}/.env.local`, ...own]
}
