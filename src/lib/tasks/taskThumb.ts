/**
 * Two of the Checklist's presses on a phone (findings 480 and 481, read at 375 px): Manage's **＋ New task** stood
 * 116 by 42, and the × of a task window 23 by 32. Each stands a thumb's 44 px there. At a desk each is as it was. Pure.
 */
import type { CSSProperties } from 'react'
import { PHONE_PRESS_MIN_HEIGHT, thumbInLine } from '../phonePress'

/** The height of Manage's tools at a desk: the search box, the *Filter by assignee* pick box and ＋ New task. */
export const MANAGE_TOOL_HEIGHT = 42

/**
 * One of Manage's three tools. They stand on one row, so all three take the thumb's height together and the row
 * stays level. `types`: a box a person types or picks in also types at 16 px on a phone, under which a phone's Safari
 * zooms the page in on a tap.
 */
export function manageToolFloor(phone: boolean, types = false): CSSProperties {
  if (!phone) return { height: MANAGE_TOOL_HEIGHT }
  return types ? { height: PHONE_PRESS_MIN_HEIGHT, fontSize: 16 } : { height: PHONE_PRESS_MIN_HEIGHT }
}

/** A task window's × as it is drawn, in px: what the phone's margins give back. */
export const TASK_WINDOW_CLOSE_DRAWN = { width: 23, height: 32 } as const
/** The room between the head's presses (`TaskWindowShell`'s 0.5rem): the most the × may reach toward its neighbour. */
export const TASK_WINDOW_HEAD_GAP = 8

/**
 * A task window's ×, shared by New task, a task's Edit and the roadmap's Add task. On a phone it is a thumb's square.
 * The margins give back what it grew by, so the head is as tall as it was. At its left it gives back the head's own
 * gap and no more, so its reach meets a press beside it and never lies over it.
 */
export function taskWindowClosePress(phone: boolean): CSSProperties {
  if (!phone) return {}
  const side = (PHONE_PRESS_MIN_HEIGHT - TASK_WINDOW_CLOSE_DRAWN.width) / 2
  return { ...thumbInLine(TASK_WINDOW_CLOSE_DRAWN.height), minWidth: PHONE_PRESS_MIN_HEIGHT, marginLeft: -Math.min(side, TASK_WINDOW_HEAD_GAP), marginRight: -side }
}
