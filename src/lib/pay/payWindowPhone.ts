import { PHONE_STACK_TABLE_CSS } from '../phoneStackTable'
import { PHONE_SCREEN_MAX_WIDTH, phoneThumbPressesCss } from '../phonePress'

/** Every window the pay tabs open carries `data-pay-window` on its panel, and so does a view whose presses a desk draws small (Payments). */
const PANEL = '[data-pay-window]'

/**
 * The pay windows on a phone (punch list #516): each press a fingertip tall, and a box a person types in at 16 px,
 * since an iPhone zooms the page into a smaller one. A wide table in one reads as rows (`data-phone-stack`). People draws it once for the pay tabs, so the same window
 * opened from another page keeps its look. A desk takes nothing from it.
 */
export const PAY_WINDOW_PHONE_CSS =
  phoneThumbPressesCss(PANEL) +
  ` ${PHONE_STACK_TABLE_CSS}` +
  ` @media (max-width: ${PHONE_SCREEN_MAX_WIDTH}px) { ` +
  `${PANEL} input:not([type='checkbox']):not([type='radio']):not([type='file']), ${PANEL} select, ${PANEL} textarea { font-size: 16px !important; } ` +
  `${PANEL} input:not([type='checkbox']):not([type='radio']):not([type='file']) { min-height: 44px; box-sizing: border-box; } }`
