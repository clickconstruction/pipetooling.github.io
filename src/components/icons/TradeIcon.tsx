/**
 * One picture for each trade, drawn beside the trade's name and never in place of it: water drops for
 * Plumbing, a bolt for Electrical, a fan for HVAC. A trade added to `service_types` later draws the
 * hammer until it is given its own. The icon takes the colour of the words it sits beside.
 */
import { Droplets, Fan, Hammer, Zap, type LucideIcon } from 'lucide-react'

const TRADE_ICONS: Readonly<Record<string, LucideIcon>> = {
  plumbing: Droplets,
  electrical: Zap,
  hvac: Fan,
}

export function TradeIcon({ trade, size = 18 }: { trade: string; size?: number }) {
  const Icon = TRADE_ICONS[trade.trim().toLowerCase()] ?? Hammer
  return <Icon size={size} strokeWidth={2.25} aria-hidden style={{ flexShrink: 0 }} />
}
