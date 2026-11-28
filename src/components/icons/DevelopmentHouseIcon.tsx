/**
 * Font Awesome Free v7.3.1 — https://fontawesome.com License — https://fontawesome.com/license/free
 * Copyright 2026 Fonticons, Inc.
 * House-with-boundary icon (solid), native 640×640 viewBox. Marks the
 * Development (group of jobs) line on job rows (Stages Job column, Job
 * Detail, Edit Job) — the sibling of GcHardHatIcon for the GC line.
 * `outline` draws the same house hollow: the development filter's mark for
 * the records with no development (`DevelopmentFilterPress`).
 */
import type { CSSProperties } from 'react'

type Props = {
  size?: number
  style?: CSSProperties
  outline?: boolean
}

export default function DevelopmentHouseIcon({ size = 12, style, outline = false }: Props) {
  const fixedSize = !(style && ('width' in style || 'height' in style))
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 640 640"
      {...(fixedSize ? { width: size, height: size } : {})}
      aria-hidden
      focusable="false"
      style={{ display: 'block', ...style }}
    >
      <path
        {...(outline ? { fill: 'none', stroke: 'currentColor', strokeWidth: 52, strokeLinejoin: 'round' as const } : { fill: 'currentColor' })}
        d="M298.2 72.6C310.5 61.2 329.5 61.2 341.7 72.6L432 156.3L432 144C432 126.3 446.3 112 464 112L496 112C513.7 112 528 126.3 528 144L528 245.5L565.8 280.6C575.4 289.6 578.6 303.5 573.8 315.7C569 327.9 557.2 336 544 336L528 336L528 512C528 547.3 499.3 576 464 576L176 576C140.7 576 112 547.3 112 512L112 336L96 336C82.8 336 71 327.9 66.2 315.7C61.4 303.5 64.6 289.5 74.2 280.6L298.2 72.6zM280 288C266.7 288 256 298.7 256 312L256 392C256 405.3 266.7 416 280 416L360 416C373.3 416 384 405.3 384 392L384 312C384 298.7 373.3 288 360 288L280 288z"
      />
    </svg>
  )
}
