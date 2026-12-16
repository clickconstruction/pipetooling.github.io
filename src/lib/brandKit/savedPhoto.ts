import { formatErrorMessage } from '../../utils/errorHandling'
import { OFFLINE_ERROR_MESSAGE } from '../networkErrorMessage'
import type { CardIo, CardPhoto } from './cardIo'
import { CARD_WORDS } from './cardWords'

/** A failed read says nothing about the save that may have just succeeded. */
export function savedPhotoError(error: unknown): string {
  const reason = formatErrorMessage(error, '')
  return reason === OFFLINE_ERROR_MESSAGE ? CARD_WORDS.savedPhotoOffline : reason
}

export type SavedPhoto =
  | { state: 'absent' | 'reading' }
  | { state: 'failed'; error: unknown }
  | { state: 'ready'; photo: CardPhoto }

/** One reader per card. A replacement, removal or cleanup retires both outcomes of an earlier read. */
export function savedPhotoReader(io: Pick<CardIo, 'photo'>, show: (result: SavedPhoto) => void) {
  let latest = 0
  return {
    cancel() {
      latest++
    },
    async read(path: string | null) {
      const request = ++latest
      if (!path) return show({ state: 'absent' })
      show({ state: 'reading' })
      let photo: CardPhoto
      try {
        photo = await io.photo(path)
      } catch (error) {
        if (request === latest) show({ state: 'failed', error })
        return
      }
      if (request === latest) show({ state: 'ready', photo })
    },
  }
}
