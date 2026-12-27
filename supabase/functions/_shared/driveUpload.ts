/**
 * Google Drive through the service account (lifted from drive-intake for Submittals 6c so
 * the package filing shares one implementation): the JWT-bearer token, find-or-create a
 * folder, reuse-or-upload a file from a URL. Setup and the delegation note:
 * docs/DRIVE_INTAKE_SETUP.md. Idempotent by name: an existing same-name folder or file is
 * reused, never duplicated. `uploadBytes` (the trade portal's P5a-1) puts bytes the caller holds
 * in a folder as a new file, with no reuse: `uploadFromUrl` calls it for its upload half.
 */

/** The fields this file reads off one of Google's answers. */
export type DriveAnswerBody = { id?: string; access_token?: string; error_description?: string; error?: { message?: string } | string; files?: Array<{ id?: string; name?: string }> }

/** One answer as read: its JSON, or an empty body and the page's own title when Google sent a web page. */
export type DriveAnswer = { body: DriveAnswerBody; page: string | null; unread: boolean }

/** The longest title kept off a page-shaped answer. */
export const DRIVE_PAGE_TITLE_MAX = 120

/**
 * The title of a web page Google sent where its JSON should be, as a person reads it: `Error 502 (Server Error)`
 * from `<title>Error 502 (Server Error)!!1</title>`. Null when the page has none. Pure.
 */
export function drivePageTitle(text: string): string | null {
  const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(text)
  const title = (m?.[1] ?? '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/!!1$/, '')
    .trim()
  if (!title) return null
  return title.length > DRIVE_PAGE_TITLE_MAX ? `${title.slice(0, DRIVE_PAGE_TITLE_MAX - 1).trimEnd()}…` : title
}

/**
 * One answer's text read without throwing (v2.7642). Google's front door sends a web page when it is busy or a
 * gateway failed, and a bare `res.json()` threw `Unexpected token '<'` on it, which lost the status and reached the
 * screen as the one word `failed` (the receipt photo of 2026-11-17). `unread` is true when the text was not JSON,
 * so a caller that lists can refuse to read a page as an empty list. Pure.
 */
export function driveAnswerOf(text: string): DriveAnswer {
  const trimmed = text.trim()
  if (!trimmed) return { body: {}, page: null, unread: false }
  try {
    const parsed = JSON.parse(trimmed) as unknown
    return { body: parsed && typeof parsed === 'object' ? (parsed as DriveAnswerBody) : {}, page: null, unread: false }
  } catch {
    return { body: {}, page: drivePageTitle(trimmed), unread: true }
  }
}

/** What an answer says went wrong: Drive's message, Google's, the page's own title, or `unknown`. Pure. */
export function driveAnswerWords(answer: DriveAnswer): string {
  const { error, error_description } = answer.body
  if (error && typeof error === 'object' && error.message) return error.message
  if (error_description) return error_description
  if (typeof error === 'string' && error) return error
  return answer.page ?? 'unknown'
}

async function readDriveAnswer(res: Response): Promise<DriveAnswer> {
  return driveAnswerOf(await res.text().catch(() => ''))
}

/** A list read's answer: its JSON, or a throw that keeps the status when Google sent a page (never an empty list). */
async function readDriveList(res: Response): Promise<DriveAnswerBody> {
  const answer = await readDriveAnswer(res)
  if (answer.unread) throw new Error(`Drive answered ${res.status}${answer.page ? `: ${answer.page}` : ''}`)
  return answer.body
}

export function b64url(data: Uint8Array | string): string {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** A service-account access token (RS256 JWT bearer grant via WebCrypto); `impersonate` = domain-wide delegation. */
export async function googleAccessToken(saJson: string, impersonate?: string): Promise<string> {
  const sa = JSON.parse(saJson) as { client_email: string; private_key: string; token_uri?: string }
  const now = Math.floor(Date.now() / 1000)
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claims = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/drive',
    aud: sa.token_uri ?? 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
    ...(impersonate ? { sub: impersonate } : {}),
  }))
  const pem = sa.private_key.replace(/-----[A-Z ]+-----/g, '').replace(/\s+/g, '')
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0))
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${claims}`)))
  const jwt = `${header}.${claims}.${b64url(sig)}`
  const res = await fetch(sa.token_uri ?? 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }),
  })
  const answer = await readDriveAnswer(res)
  if (!res.ok || !answer.body.access_token) throw new Error(`Google token exchange failed (${res.status}): ${driveAnswerWords(answer)}`)
  return answer.body.access_token
}

export const DRIVE = 'https://www.googleapis.com/drive/v3'

export async function findOrCreateFolder(token: string, parentId: string, name: string): Promise<{ id: string; created: boolean }> {
  const q = encodeURIComponent(`name = '${name.replace(/'/g, "\\'")}' and '${parentId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`)
  const found = await fetch(`${DRIVE}/files?q=${q}&fields=files(id,name)&supportsAllDrives=true&includeItemsFromAllDrives=true`, {
    headers: { Authorization: `Bearer ${token}` },
  }).then(readDriveList)
  if (found.files?.[0]?.id) return { id: found.files[0].id, created: false }
  const res = await fetch(`${DRIVE}/files?supportsAllDrives=true&fields=id`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder', parents: [parentId] }),
  })
  const answer = await readDriveAnswer(res)
  if (!res.ok || !answer.body.id) throw new Error(`Folder create failed (${res.status}): ${driveAnswerWords(answer)}`)
  return { id: answer.body.id, created: true }
}

/** file/d/<id>, open?id=, uc?id= → the Drive file id; null for a non-Drive URL. */
export function driveFileIdFromUrl(url: string): string | null {
  const m = /drive\.google\.com\/(?:file\/d\/([\w-]{20,})|(?:open|uc)\?(?:[^#]*&)?id=([\w-]{20,}))/.exec(url)
  return m?.[1] ?? m?.[2] ?? null
}

/** drive.google.com/drive/folders/<id> → the folder id; null otherwise. */
export function driveFolderIdFromUrl(url: string | null | undefined): string | null {
  if (!url) return null
  const m = /drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/([\w-]{20,})/.exec(url)
  return m?.[1] ?? null
}

export async function findExistingFile(token: string, folderId: string, name: string): Promise<string | null> {
  const q = encodeURIComponent(`name = '${name.replace(/'/g, "\\'")}' and '${folderId}' in parents and mimeType != 'application/vnd.google-apps.folder' and trashed = false`)
  const found = await fetch(`${DRIVE}/files?q=${q}&fields=files(id,name)&supportsAllDrives=true&includeItemsFromAllDrives=true`, {
    headers: { Authorization: `Bearer ${token}` },
  }).then(readDriveList)
  return found.files?.[0]?.id ?? null
}

/** Reuse-or-upload: a same-name file already in the folder is returned instead of uploaded twice. */
export async function uploadFromUrl(token: string, folderId: string, url: string, fileName: string): Promise<{ id: string; name: string; reused: boolean }> {
  const driveId = driveFileIdFromUrl(url)
  let name = fileName
  if (driveId) {
    const metaRes = await fetch(`${DRIVE}/files/${driveId}?fields=name&supportsAllDrives=true`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (metaRes.ok) {
      const m = await metaRes.json()
      if (m.name && !fileName.trim()) name = String(m.name)
      else if (m.name && fileName.endsWith(' - plans.pdf')) name = String(m.name)
    }
  }
  const existingId = await findExistingFile(token, folderId, name)
  if (existingId) return { id: existingId, name, reused: true }
  let src: Response
  if (driveId) {
    src = await fetch(`${DRIVE}/files/${driveId}?alt=media&supportsAllDrives=true`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!src.ok) throw new Error(`Drive source fetch failed (${src.status}) — is the file (or its folder) shared with the service account?`)
  } else {
    src = await fetch(url)
    if (!src.ok || !src.body) throw new Error(`Could not fetch the source (${src.status})`)
  }
  const fileBytes = new Uint8Array(await src.arrayBuffer())
  const { id } = await uploadBytes(token, folderId, fileBytes, name, src.headers.get('content-type') ?? 'application/pdf')
  return { id, name, reused: false }
}

/**
 * Upload bytes as a new file in the folder: one multipart upload, never a reuse by name. Throws with Drive's reason.
 * `appProperties` are the app's own marks on the file, read back only by the app (a bid photo carries its row's id, so
 * the folder's listing knows the file already has a row).
 */
export async function uploadBytes(token: string, folderId: string, bytes: Uint8Array, name: string, mime: string, appProperties?: Record<string, string>): Promise<{ id: string }> {
  const meta = appProperties ? { name, parents: [folderId], appProperties } : { name, parents: [folderId] }
  const boundary = 'drive-upload-' + crypto.randomUUID()
  const pre = new TextEncoder().encode(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: ${mime}\r\n\r\n`,
  )
  const post = new TextEncoder().encode(`\r\n--${boundary}--`)
  const payload = new Uint8Array(pre.length + bytes.length + post.length)
  payload.set(pre, 0)
  payload.set(bytes, pre.length)
  payload.set(post, pre.length + bytes.length)
  const res = await fetch(`https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}` },
    body: payload,
  })
  const answer = await readDriveAnswer(res)
  if (!res.ok || !answer.body.id) throw new Error(`Upload failed (${res.status}): ${driveAnswerWords(answer)}`)
  return { id: answer.body.id }
}

/**
 * An upload in pieces (punch list #319 PR 2, a customer's video on its way to Drive): Drive hands out one address for
 * the file, each piece goes to it with the bytes it covers, and Drive says how far it has got. The address is good for
 * a week, so a copy that is cut off asks where it stopped and goes on from there. A piece is a multiple of 256 KiB,
 * except the last.
 */
export async function startResumableUpload(token: string, folderId: string, name: string, mime: string, totalBytes: number): Promise<string> {
  const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': mime, 'X-Upload-Content-Length': String(totalBytes) },
    body: JSON.stringify({ name, parents: [folderId] }),
  })
  const uri = res.headers.get('location')
  if (!res.ok || !uri) {
    throw new Error(`Upload start failed (${res.status}): ${driveAnswerWords(await readDriveAnswer(res))}`)
  }
  await res.body?.cancel()
  return uri
}

// Drive answers a piece that is not the last with 308 and no Location. A 308 with no Location is not a redirect to
// follow: fetch hands the response back as it is, so the calls below ask for nothing special.

/** How far Drive has got, from its `Range: bytes=0-N` header: N + 1, or 0 with none. */
function resumableOffset(res: Response): number {
  const m = /bytes=0-(\d+)/.exec(res.headers.get('range') ?? '')
  return m ? Number(m[1]) + 1 : 0
}

/** One piece. Answers the file's id when it was the last piece, else how far Drive has got. */
export async function putResumablePiece(token: string, sessionUri: string, bytes: Uint8Array<ArrayBuffer>, contentRange: string): Promise<{ id: string } | { offset: number }> {
  const res = await fetch(sessionUri, { method: 'PUT', headers: { Authorization: `Bearer ${token}`, 'Content-Range': contentRange }, body: bytes })
  if (res.status === 308) {
    await res.body?.cancel()
    return { offset: resumableOffset(res) }
  }
  const answer = await readDriveAnswer(res)
  if ((res.status === 200 || res.status === 201) && answer.body.id) return { id: answer.body.id }
  throw new Error(`Upload piece failed (${res.status}): ${driveAnswerWords(answer)}`)
}

/** Where an upload in pieces stands: whole (its id), part way (the offset), or null when Drive no longer knows the address. */
export async function resumableStatus(token: string, sessionUri: string, totalBytes: number): Promise<{ id: string } | { offset: number } | null> {
  const res = await fetch(sessionUri, { method: 'PUT', headers: { Authorization: `Bearer ${token}`, 'Content-Range': `bytes */${totalBytes}` } })
  if (res.status === 308) {
    await res.body?.cancel()
    return { offset: resumableOffset(res) }
  }
  const answer = await readDriveAnswer(res)
  if ((res.status === 200 || res.status === 201) && answer.body.id) return { id: answer.body.id }
  if (res.status === 404 || res.status === 410) return null
  throw new Error(`Upload status failed (${res.status}): ${driveAnswerWords(answer)}`)
}
