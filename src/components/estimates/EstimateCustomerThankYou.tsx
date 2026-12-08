const DEFAULT_THANK_YOU_BODY =
  'Your response has been recorded. The contractor will follow up with you. We are excited to see you soon.'

export type EstimateCustomerThankYouProps = {
  /** Shown in staff preview only */
  previewBanner?: string
  title?: string
  body?: string
  /** Defaults to chick.png */
  footerImageSrc?: string
  /**
   * The card around it already keeps its own padding over the heading, so this adds none at the top (the page
   * after a paper is signed, v2.9539). Left out, the 2rem at the top stands, for a page that draws it bare.
   */
  flushTop?: boolean
}

export default function EstimateCustomerThankYou({
  previewBanner,
  title = 'Thank you',
  body = DEFAULT_THANK_YOU_BODY,
  footerImageSrc = `${import.meta.env.BASE_URL}chick.png`,
  flushTop = false,
}: EstimateCustomerThankYouProps) {
  const showBody = (body ?? '').trim().length > 0
  return (
    <div data-testid="customer-thank-you" style={{ fontFamily: 'system-ui, sans-serif', padding: flushTop ? '0 2rem 2rem' : '2rem', maxWidth: 640, margin: '0 auto' }}>
      {previewBanner ? (
        <p
          style={{
            margin: '0 0 1rem',
            fontSize: '0.85rem',
            color: 'var(--text-muted)',
            background: 'var(--bg-subtle)',
            padding: '0.5rem 0.75rem',
            borderRadius: 6,
          }}
        >
          {previewBanner}
        </p>
      ) : null}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
        }}
      >
        <h1 style={{ color: 'var(--text-green-800)', margin: '0 0 0.75rem' }}>{title}</h1>
        {showBody ? (
          <p style={{ margin: '0 0 1.25rem', lineHeight: 1.5 }}>{body}</p>
        ) : null}
        <img
          src={footerImageSrc}
          alt=""
          style={{ maxWidth: 320, width: '100%', height: 'auto', display: 'block', borderRadius: 8 }}
        />
      </div>
    </div>
  )
}
