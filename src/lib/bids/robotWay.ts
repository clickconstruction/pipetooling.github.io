/**
 * The bid's way with the robots (punch list #468, step 2): the choice of three a bid carries, on its form and
 * on the robot's sheet. *Beside me*: she sees each step of the robot's work by checking it. *Blind*: the robot
 * bids alone to the end, as every bid did before this card. *Leave this one to me*: no robot, the press the
 * status sheet has had since v2.5732.
 *
 * Two columns hold it. `bids.robot_opt_out` is *Leave this one to me*, as it always was, so the dispatcher and
 * the coverage math read nothing new. `bids.robot_way` (`beside` | `blind`) is the way a robot bids when one
 * does, and it is kept under an opt-out, so *Let the robot back in* returns the bid to the way it had.
 *
 * Who is offered *Beside me* is one `app_settings` row (`robots_beside_v1`), a dev's to set: a switch a person,
 * on for everyone until a person is listed off, and a switch for live bids, off until the owner says. While
 * live bids are off only a ZZ bid can be *Beside me*, and every other bid's form and sheet read as they did.
 *
 * Pure module: no React, no Supabase. Every sentence a first-timer reads is held to `plainWordsFailures`.
 */
import { isZzBidName } from '../../../supabase/functions/_shared/zzTestJob'

export const ROBOT_WAYS = ['beside', 'blind', 'left'] as const
export type RobotWay = (typeof ROBOT_WAYS)[number]

/** What `bids.robot_way` holds: the way a robot bids when one does. */
export type RobotWayColumn = 'beside' | 'blind'

/** The label over the three presses. */
export const ROBOT_WAY_HEADING = 'Robots on this bid'

export type RobotWayWords = {
  /** The press's name, bold. */
  name: string
  /** One sentence under the name. */
  sentence: string
  /** The line under the three presses once this one is chosen: what the choice means for the score. */
  means: string
}

export const ROBOT_WAY_WORDS: Record<RobotWay, RobotWayWords> = {
  beside: {
    name: 'Beside me',
    sentence: 'I see each step of the robot’s work by checking it.',
    means: 'Side by side. You see the robot’s work a step at a time, by checking it. A bid you check is left out of the blind score.',
  },
  blind: {
    name: 'Blind',
    sentence: 'The robot bids alone to the end.',
    means: 'Blind. You see its fixtures at the seal and its number once yours has gone out. This bid counts in the blind score.',
  },
  left: {
    name: 'Leave this one to me',
    sentence: 'No robot on this bid.',
    means: 'No robot. Nothing is scored. Let the robot back in from its status sheet.',
  },
}

/** The `app_settings` row's JSON: who is offered *Beside me*. */
export type RobotsBesideSettings = {
  /** Off: only a ZZ bid can be *Beside me*. On: every new bid can. */
  liveBids: boolean
  /** The people switched off, by user id. Everyone else is on. */
  off: string[]
}

export const ROBOTS_BESIDE_DEFAULTS: RobotsBesideSettings = { liveBids: false, off: [] }

/** The row's `value_text` as settings. A missing or broken row reads as the defaults: on for everyone, live bids off. */
export function parseRobotsBeside(valueText: string | null | undefined): RobotsBesideSettings {
  try {
    const raw = JSON.parse(valueText ?? '') as { liveBids?: unknown; off?: unknown }
    if (!raw || typeof raw !== 'object') return { ...ROBOTS_BESIDE_DEFAULTS, off: [] }
    const off = Array.isArray(raw.off) ? [...new Set(raw.off.filter((id): id is string => typeof id === 'string' && id.trim() !== ''))] : []
    return { liveBids: raw.liveBids === true, off }
  } catch {
    return { ...ROBOTS_BESIDE_DEFAULTS, off: [] }
  }
}

/** The settings as the row's `value_text`, the people in a steady order so two saves of the same list are equal. */
export function serializeRobotsBeside(settings: RobotsBesideSettings): string {
  return JSON.stringify({ liveBids: settings.liveBids === true, off: [...new Set(settings.off)].sort() })
}

/** One person switched on or off, the rest as they were. */
export function withPersonBeside(settings: RobotsBesideSettings, userId: string, on: boolean): RobotsBesideSettings {
  const off = settings.off.filter((id) => id !== userId)
  if (!on) off.push(userId)
  return { liveBids: settings.liveBids, off }
}

export function personHasBeside(settings: RobotsBesideSettings, userId: string | null | undefined): boolean {
  return !!userId && !settings.off.includes(userId)
}

export type BesideOfferInput = {
  settings: RobotsBesideSettings
  /** The person at the screen. */
  userId: string | null | undefined
  /** The bid's name as it stands, typed or saved. */
  projectName: string | null | undefined
  /** A robot signed in to the app is never offered it. */
  isDigitalTwin?: boolean
}

/** True when this person may set this bid *Beside me*: she is switched on, and the bid is a ZZ bid until live bids are on. */
export function besideOffered({ settings, userId, projectName, isDigitalTwin = false }: BesideOfferInput): boolean {
  if (isDigitalTwin || !personHasBeside(settings, userId)) return false
  return settings.liveBids || isZzBidName(projectName)
}

/** The way of a saved bid. A bid made before the column reads *Blind*. */
export function robotWayOf(bid: { robot_opt_out?: boolean | null; robot_way?: string | null }): RobotWay {
  if (bid.robot_opt_out === true) return 'left'
  return bid.robot_way === 'beside' ? 'beside' : 'blind'
}

/** The way a robot bids on the bid when one does, whatever the opt-out says. */
export function robotWayColumnOf(bid: { robot_way?: string | null }): RobotWayColumn {
  return bid.robot_way === 'beside' ? 'beside' : 'blind'
}

/** What a new bid starts on: *Beside me* for a person it is offered to, *Blind* for everyone else. */
export function startingRobotWay(offered: boolean): RobotWayColumn {
  return offered ? 'beside' : 'blind'
}

/** The way a press may save: *Beside me* stands only where it is offered. */
export function settledRobotWay(picked: RobotWayColumn, offered: boolean): RobotWayColumn {
  return picked === 'beside' && offered ? 'beside' : 'blind'
}

/**
 * The two columns a press on one of the three writes. *Leave this one to me* keeps the way the bid had, so
 * *Let the robot back in* returns to it.
 */
export function robotWayColumns(way: RobotWay, had: RobotWayColumn): { robot_opt_out: boolean; robot_way: RobotWayColumn } {
  if (way === 'left') return { robot_opt_out: true, robot_way: had }
  return { robot_opt_out: false, robot_way: way }
}

/** The presses to draw, in order. *Beside me* is drawn only where it is offered, or where the bid already is one. */
export function robotWayChoices(offered: boolean, current: RobotWay, had: RobotWayColumn): RobotWay[] {
  const beside = offered || current === 'beside' || had === 'beside'
  return beside ? ['beside', 'blind', 'left'] : ['blind', 'left']
}

/** True when the form and the sheet draw the choice of three. False: they read as they did before this card. */
export function robotWayChoiceShown(offered: boolean, bid: { robot_way?: string | null } | null): boolean {
  return offered || (bid != null && bid.robot_way === 'beside')
}

/** The toast after a press on the sheet. */
export function robotWayToast(way: RobotWay): string {
  if (way === 'beside') return 'The robot bids beside you on this bid.'
  if (way === 'blind') return 'The robot bids this one blind.'
  return 'The robot leaves this bid to you. It stops within five minutes.'
}

/** The sheet's one line over the fold: *Beside me*, with the press that opens the three. */
export const ROBOT_WAY_CHANGE_LABEL = 'Change'

/** The dev's card: the switch for live bids, and the line under it for each state. */
export const ROBOTS_BESIDE_CARD_TITLE = 'Beside me'
export const ROBOTS_BESIDE_LIVE_LABEL = 'Live bids too'
export function robotsBesideLiveWords(liveBids: boolean): string {
  return liveBids
    ? 'A new bid starts Beside me for every person switched on.'
    : 'Only a ZZ bid can be Beside me. Every other bid reads as it did.'
}
export function robotsBesidePeopleWords(total: number, off: number): string {
  if (total === 0) return 'Nobody bids yet.'
  if (off === 0) return total === 1 ? 'The 1 person who bids is switched on.' : `All ${total} people who bid are switched on.`
  return `${total - off} of ${total} people who bid are switched on.`
}
