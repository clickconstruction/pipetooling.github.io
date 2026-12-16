// Only fixed government endpoints. Never dereference links from a job or message.
import { brief, eq, uniq } from './sources.js'
const tx =
  'https://feature.geographic.texas.gov/arcgis/rest/services/Parcels/stratmap_land_parcels_48_most_recent/MapServer/identify'
const wcad = 'https://search.wcad.org/Property-Detail/PropertyQuickRefID/'
const usps = 'https://apis.usps.com/'
export const trackingNumber = (v) => {
  const t = String(v ?? '')
    .replace(/[ -]/g, '')
    .toUpperCase()
  return /^(?:\d{18,34}|[A-Z]{2}\d{9}US)$/.test(t) ? t : null
}
export const trackingUrl = (t) =>
  'https://tools.usps.com/go/TrackConfirmAction?tLabels=' + t
export const countyKey = (s) =>
  String(s ?? '')
    .trim()
    .replace(/ county$/i, '')
    .toUpperCase()
const usable = (s) => (s && !/^null$/i.test(s) ? brief(s, 240) : undefined)
async function request(fetcher, url, opts = {}) {
  const res = await fetcher(url, {
    ...opts,
    redirect: 'error',
    signal: AbortSignal.timeout(10500),
  })
  if (!res.ok) throw Error('Source HTTP ' + res.status)
  let text = '',
    bytes = 0
  const decoder = new TextDecoder()
  for await (const chunk of res.body) {
    bytes += chunk.length
    if (bytes > 1100000) throw Error('Source too large')
    text += decoder.decode(chunk, { stream: true })
  }
  return text + decoder.decode()
}
export function parseWcad(html, id) {
  const text = html
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
  const header =
    /Property Address Tax Year (20\d\d) Market Value (R\d+) (.{1,360}?) \1 /i.exec(
      text,
    )
  const owner = /OWNER INFORMATION Owner Name (.{1,200}?) Owner ID\b/i.exec(
    text,
  )?.[1]
  const legal = /Legal Description (.{1,500}?) Neighborhood\b/i.exec(text)?.[1]
  if (
    !header ||
    header[2] !== id ||
    !owner ||
    !legal ||
    !header[3].startsWith(owner + ' ')
  )
    throw Error('Unconfirmed WCAD record')
  const situs = header[3].slice(owner.length).trim()
  if (!situs || !/Property Status Active\b/i.test(text))
    throw Error('WCAD record unclear')
  return {
    source: 'Williamson CAD',
    url: wcad + id,
    county: 'Williamson',
    parcel_id: id,
    tax_year: header[1],
    owner: usable(owner),
    address: usable(situs),
    legal: usable(legal),
  }
}
export function pinQuery(lat, lng) {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < 25 ||
    lat > 37 ||
    lng < -107 ||
    lng > -93
  )
    throw Error('Invalid Texas coordinates')
  return (
    tx +
    '?' +
    new URLSearchParams({
      geometry: lng + ',' + lat,
      geometryType: 'esriGeometryPoint',
      sr: '4326',
      layers: 'all:0',
      tolerance: '1',
      mapExtent: [lng - 0.005, lat - 0.005, lng + 0.005, lat + 0.005].join(','),
      imageDisplay: '400,400,96',
      returnGeometry: 'false',
      f: 'json',
    })
  )
}
export function parseTexas(data) {
  if (data?.error || data?.results?.length !== 1)
    throw Error('No unique parcel')
  const row = Object.fromEntries(
    Object.entries(data.results[0].attributes ?? {}).map(([k, v]) => [
      k.toLowerCase(),
      usable(v),
    ]),
  )
  if (!row.prop_id || !row.county || !row.situs_addr || !row.owner_name)
    throw Error('Incomplete parcel')
  return {
    source: 'Texas StratMap map point (candidate only)',
    url: tx,
    county: row.county,
    parcel_id: row.prop_id,
    tax_year: row.tax_year,
    owner: row.owner_name,
    address: row.situs_addr,
    legal: row.legal_desc,
  }
}
async function accessToken(env, fetcher) {
  if (env.USPS_ACCESS_TOKEN) return env.USPS_ACCESS_TOKEN
  if (!env.USPS_CLIENT_ID || !env.USPS_CLIENT_SECRET) return null
  const token = JSON.parse(
    await request(fetcher, usps + 'oauth2/v3/token', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'client_credentials',
        client_id: env.USPS_CLIENT_ID,
        client_secret: env.USPS_CLIENT_SECRET,
      }),
    }),
  )
  if (typeof token.access_token !== 'string' || !token.access_token)
    throw Error('No authorization')
  return token.access_token
}
export function parsePostal(data, number) {
  if (
    !number ||
    trackingNumber(data?.trackingNumber) !== number ||
    typeof data.status !== 'string' ||
    !data.status.trim() ||
    data.error
  )
    throw Error('Unconfirmed tracking response')
  const events = (Array.isArray(data.trackingEvents) ? data.trackingEvents : [])
    .filter((x) => x?.eventType)
    .map((e) => ({
      event: brief(e.eventType, 140),
      at: brief(e.eventTimestamp, 45),
      zip: brief(e.eventZIPCode || e.eventZIP, 10),
    }))
    .sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0))
  return {
    source: 'USPS',
    tracking: number,
    status: brief(data.status, 160),
    category: brief(data.statusCategory, 65),
    latest: events[0],
    exception: events.find((e) => postalProblem(e.event)),
    destination_zip: brief(data.destinationZIPCode || data.destinationZIP, 10),
  }
}
export const postalProblem = (s) =>
  /\b(?:unclaimed|undeliverable|refused|return(?:ed|ing)?(?: to sender)?|insufficient address|no such number|delivery exception|failed|not delivered)\b/i.test(
    s ?? '',
  )
export async function refreshSources(
  { job, property, register, numbers, r },
  { fetcher = fetch, env = {} } = {},
) {
  const gaps = [],
    parcels = [],
    postal = [],
    checks = []
  const address = String(job.job_address || property.address || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
  const texas =
    /\b(?:tx|texas)\s*(?:\d{5}(?:-\d{4})?)?$/i.test(address) ||
    /texas|williamson appraisal district/i.test(property.parcel_source ?? '')
  const wc = texas && countyKey(property.county) === 'WILLIAMSON'
  const reviewed = (register.identities ?? []).filter(
    (p) =>
      ['parcel grantee', 'reviewed parcel'].includes(p.role) &&
      (!p.county || countyKey(p.county) === 'WILLIAMSON'),
  )
  const ids = wc
    ? uniq(
        [property.parcel_id, ...reviewed.map((p) => p.parcel_id)]
          .map((p) =>
            String(p ?? '')
              .trim()
              .toUpperCase(),
          )
          .filter((p) => /^R\d{1,12}$/.test(p)),
      )
    : []
  if (ids.length > 4)
    gaps.push('Williamson CAD lookup limited to four parcels.')
  for (const id of ids.slice(0, 4)) {
    checks.push(
      (async () => {
        try {
          parcels.push(parseWcad(await request(fetcher, wcad + id), id))
        } catch {
          gaps.push(
            'Williamson CAD ' +
              id +
              ' unavailable or not uniquely confirmed. Check ' +
              wcad +
              id,
          )
        }
      })(),
    )
  }
  if (texas && address) {
    checks.push(
      (async () => {
        try {
          const pins = await r.rows(
            'address_geocodes',
            'address_normalized,lat,lng,geocoded_at,geocode_error',
            [eq('address_normalized', address)],
            undefined,
            2,
          )
          const pin = pins[0]
          if (
            pins.length !== 1 ||
            pin.address_normalized !== address ||
            pin.geocode_error
          )
            throw Error()
          parcels.push({
            ...parseTexas(
              JSON.parse(await request(fetcher, pinQuery(pin.lat, pin.lng))),
            ),
            pin_date: pin.geocoded_at,
          })
        } catch {
          gaps.push(
            'Texas map point unavailable or ambiguous. Check the site independently.',
          )
        }
      })(),
    )
  } else gaps.push('No supported Texas site for automatic parcel lookup.')
  if (numbers.length > 8)
    gaps.push('USPS lookup limited to eight tracking numbers.')
  if (numbers.length)
    checks.push(
      (async () => {
        let token
        try {
          token = await accessToken(env, fetcher)
        } catch {
          gaps.push('USPS authentication failed.')
        }
        if (!token) {
          gaps.push(
            'Live USPS tracking unavailable. Use the official links or configure USPS API access.',
          )
          return
        }
        // USPS Tracking 3.2 has one POST for a read-only batch. Do not request
        // notifications or proof by email. A 207 can contain mixed successes.
        const batch = numbers
          .slice(0, 8)
          .filter((n) => n && trackingNumber(n) === n)
        if (!batch.length) return
        let data = []
        try {
          data = JSON.parse(
            await request(fetcher, usps + 'tracking/v3r2/tracking', {
              method: 'POST',
              headers: {
                Authorization: 'Bearer ' + token,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(
                batch.map((trackingNumber) => ({ trackingNumber })),
              ),
            }),
          )
        } catch {
          gaps.push('USPS batch request failed.')
        }
        for (const number of batch) {
          try {
            const matches = data.filter(
              (x) => trackingNumber(x?.trackingNumber) === number,
            )
            if (matches.length !== 1) throw Error()
            postal.push(parsePostal(matches[0], number))
          } catch {
            gaps.push(
              'USPS refresh unavailable or ambiguous for ' +
                number +
                '. Check the original.',
            )
          }
        }
      })(),
    )
  await Promise.all(checks)
  return {
    parcels: parcels.sort((a, b) =>
      (a.source + a.parcel_id).localeCompare(b.source + b.parcel_id),
    ),
    postal: postal.sort((a, b) => a.tracking.localeCompare(b.tracking)),
    gaps: gaps.sort(),
    checked_at: new Date().toISOString(),
  }
}
