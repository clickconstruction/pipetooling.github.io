// portal-link-shell -- REFERENCE COPY of the Cloudflare Worker deployed on the
// clickplumbing.com zone, route my.clickplumbing.com/* (portal custom-links
// train, v2.2033). The live copy is edited in the Cloudflare dashboard
// (Workers & Pages -> portal-link-shell); keep this file in sync when it
// changes. It exists so texted portal links unfurl as rich cards:
//
//   iMessage/WhatsApp/Slack fetch the URL and read Open Graph tags; this
//   Worker returns a 200 HTML shell carrying those tags (branded card image
//   from clicktooling.com/portal-og-card.png, title personalized by
//   prettifying the slug -- no data lookup, nothing the URL doesn't already
//   say), then instantly bounces humans to clicktooling.com/p/<slug> via
//   meta-refresh + JS. Preview fetchers don't run JS, people never see it.
//
// NOTE: Cloudflare Redirect Rules run BEFORE Workers -- the old "portal short
// links" 301 rule had to be deleted when this Worker took over the route.
// noindex everywhere: customer slugs must not be indexed by search engines.
//
// Since v2.6678 (punch list #281, 2026-11-08) the same Worker also carries the
// estimate text's short link: my.clickplumbing.com/e/<code> answers a 301 to
// clicktooling.com/e/<code>, lower-cased, before the slug check. No shell and no
// card on purpose: an estimate is a private page, and a text's preview card would
// show the customer's estimate to anyone the text is forwarded to. The apex
// clickplumbing.com is served by GitHub Pages with DNS-only records (no
// Cloudflare proxy), so a Redirect Rule there could not fire; this host could.
//
// Since v2.6768 (punch list #290, 2026-11-08) the same Worker carries the bill
// text's short link the same way: my.clickplumbing.com/pay/<bill id or code>
// answers a 301 to clicktooling.com/pay/<the same>, lower-cased, before the slug
// check. The app's /pay/:id page asks Stripe for the bill's current payment link
// at click time, so the texted link never expires as Stripe's own does (30 days
// after the due date). No shell and no card: a bill is a private page.
//
// Since v2.7286 (punch list #299, 2026-11-14) the same Worker carries the receipt
// text's short link the same way: my.clickplumbing.com/r/<code> answers a 301 to
// clicktooling.com/r/<code>, lower-cased, before the slug check. No shell and no
// card: a receipt page names a charge and whose card it was. Added in the
// dashboard on 2026-11-14 (version fe6488e1) and mirrored here the same day.
//
// Since v2.9597 (punch list #501, step 5) the same Worker carries a job's photo
// link: my.clickplumbing.com/ph/<link> answers the card shell and bounces to
// clicktooling.com/ph/<link>, the link's letters kept as they are, since a
// link's token tells capitals from small letters. The card is the company's own
// picture with the words Job photos. It looks nothing up, so it names no job and
// shows no photo: a text's card shows to anyone the text is forwarded to. The
// answer is never cached, since the link itself is the key to the photos. A path
// that is not a link's shape goes to the company's home page. Since v2.9600 the
// app's Share the link and Copy the link hand out this address
// (photoLinkOrigin in src/lib/photos/photoLinkOrigin.ts), and that release
// shipped only after the dashboard's copy was replaced with this file and read
// back. So this route must stay: a photo link handed out since then opens here.

// clicktooling since the domain cutover (v2.2495); pipetooling 301s here anyway.
const TARGET = 'https://clicktooling.com/p/';
const HOME = 'https://clickplumbing.com/';
const CARD = 'https://clicktooling.com/portal-og-card.png';
const ICON = 'https://clicktooling.com/portal-og-icon.png';
const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/;
// #501: a photo link's token, as `photo-share` reads it (photoShareTokenShape).
const PHOTO_LINK_RE = /^[A-Za-z0-9_-]{16,64}$/;
const PHOTO_TARGET = 'https://clicktooling.com/ph/';

function prettyName(slug) {
  return slug
    .split('-')
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
}

/** The card shell: Open Graph tags for a text's preview, then an instant bounce to the page for a person. */
function shellHtml({ title, desc, shortUrl, target, opening }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="robots" content="noindex, nofollow">
<meta property="og:site_name" content="Click Plumbing &amp; Electrical">
<meta property="og:type" content="website">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${desc}">
<meta property="og:url" content="${shortUrl}">
<meta property="og:image" content="${CARD}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:image" content="${CARD}">
<link rel="apple-touch-icon" href="${ICON}">
<meta http-equiv="refresh" content="0; url=${target}">
<script>location.replace(${JSON.stringify(target)})</script>
<style>body{font-family:-apple-system,'Segoe UI',sans-serif;background:#f6f3ec;color:#16283c;display:grid;place-items:center;min-height:100vh;margin:0}a{color:#b0662f}</style>
</head>
<body><p>${opening}\u2026 <a href="${target}">Continue</a></p></body>
</html>`;
}

export default {
  async fetch(req) {
    const url = new URL(req.url);
    // #281: an estimate's short link forwards to the app's /e/:code route, lower-cased.
    if (url.pathname.startsWith('/e/')) return Response.redirect('https://clicktooling.com/e/' + url.pathname.slice(3).toLowerCase(), 301);
    // #290: a bill's short link forwards to the app's /pay/:id route, lower-cased.
    if (url.pathname.startsWith('/pay/')) return Response.redirect('https://clicktooling.com/pay/' + url.pathname.slice(5).toLowerCase(), 301);
    // #299: a receipt's short link forwards to the app's /r/:code route, lower-cased.
    if (url.pathname.startsWith('/r/')) return Response.redirect('https://clicktooling.com/r/' + url.pathname.slice(3).toLowerCase(), 301);
    // #501: a job's photo link answers the card shell and bounces to the app's /ph/:link page. The link's letters
    // are kept as they are, and the answer is never cached, since the link is the key to the photos.
    if (url.pathname.startsWith('/ph/')) {
      const link = url.pathname.slice(4).replace(/\/+$/, '');
      if (!PHOTO_LINK_RE.test(link)) return Response.redirect(HOME, 302);
      const html = shellHtml({
        title: 'Job photos \u00b7 Click Plumbing & Electrical',
        desc: 'Photos from the job, shared with you. No sign-in needed.',
        shortUrl: `https://my.clickplumbing.com/ph/${link}`,
        target: PHOTO_TARGET + link,
        opening: 'Opening the photos',
      });
      return new Response(html, {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer' },
      });
    }
    const slug = url.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
    if (!slug || slug === 'favicon.ico' || slug === 'apple-touch-icon.png') {
      if (slug) return Response.redirect(ICON, 302);
      return Response.redirect(HOME, 302);
    }

    const target = TARGET + encodeURIComponent(slug) + url.search;
    const name = SLUG_RE.test(slug) ? prettyName(slug) : null;
    const title = name ? `${name} \u00b7 Click Plumbing & Electrical` : 'Click Plumbing & Electrical';
    const desc = 'See open bills, pay online, or request a visit \u2014 no login needed.';
    const shortUrl = `https://my.clickplumbing.com/${slug}`;

    const html = shellHtml({ title, desc, shortUrl, target, opening: 'Opening your statement' });

    return new Response(html, {
      status: 200,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'public, max-age=300',
        'x-robots-tag': 'noindex, nofollow',
      },
    });
  },
};
