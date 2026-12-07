/**
 * Location is off for this app: the steps that turn it on, for this phone alone where the page can tell which it
 * is. A page is told only that the reading was refused. It is not told whether the person pressed no on the page's
 * own ask or the phone's settings said no. So the steps go to the phone's row for the browser, and one line after
 * them covers a no that was pressed on the page.
 *
 * The rows are the ones the Precise Location steps name (`preciseLocation.ts`), so a person is sent to one place for
 * both. Pure words: no browser and no clock.
 */
import type { PhoneKind } from './preciseLocation'

/**
 * The steps that let this app read the phone's location. Each is one press, said as a command, and the last brings
 * the person back to the press that was refused. A desk, or a phone the page cannot tell, gets one line for each kind.
 */
export function allowLocationSteps(kind: PhoneKind): string[] {
  const iphone = (row: string) => ['Open the Settings app.', 'Tap Privacy & Security, then Location Services.', `Tap ${row}.`, 'Tap While Using the App.', 'Come back to this screen and press again.']
  if (kind === 'iphone-safari' || kind === 'iphone-home') return iphone('Safari Websites')
  if (kind === 'iphone-chrome') return iphone('Chrome')
  if (kind === 'iphone-other') return iphone('the browser you are using')
  if (kind === 'android') return ['Press and hold the browser’s icon, then tap App info.', 'Tap Permissions, then Location.', 'Tap Allow only while using the app.', 'Come back to this screen and press again.']
  return [
    'iPhone: Settings, Privacy & Security, Location Services, Safari Websites. Tap While Using the App.',
    'Android: hold the browser’s icon, App info, Permissions, Location. Tap Allow only while using the app.',
    'Computer: press the icon beside the page’s address. Allow Location there.',
  ]
}

/**
 * Under the steps: the phone's row already allows it, so the no was pressed on the page. An iPhone asks again when
 * the page is loaded again. An Android browser keeps the no with the page, beside its address.
 */
export function allowLocationAlreadyWords(kind: PhoneKind): string {
  if (kind === 'android') return 'Already allowed there? In the browser, tap the icon beside the page’s address. Tap Permissions, then turn on Location.'
  if (kind === 'other') return 'Already allowed there? Load this page again. Press Allow when it asks.'
  return 'Already allowed there? Load this page again. Press Allow when the phone asks.'
}
