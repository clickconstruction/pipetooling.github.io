// The lens's seal (punch list #194) runs before every other module: in a frame the lens named it swaps
// storage, network and sensors for the invented world, and everywhere else it does nothing.
import './lib/lens/seal'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { installHoldBack } from './lib/holdBack'
import App from './App'
import { AuthProvider } from './hooks/useAuth'
import { startChunkRecoveryReload } from './lib/chunkLoadRecovery'
import { entryLoaded } from './lib/entryLoadGuard'
import { hardReloadFromRoot } from './lib/hardReload'
import { markInvitePendingFromHash, safeSessionStorage } from './lib/acceptInviteState'
import { watchTypedText } from './lib/typedText'
import { installModalBackdropGuard } from './lib/modalBackdropGuard'
import { APP_VERSION } from './lib/appVersion'
import { deviceStorage, noteBuildSeen } from './lib/buildSeen'
import './index.css'

// Every file the page needed to start has come, or this line would not run. The script in `index.html` that
// mends a page whose own script did not come (finding 767) stands down here: a file lost from now on is a page
// chunk, which the handler below and the route boundaries mend.
entryLoaded()

// The device's own record of when it changed version (`buildSeen.ts`): written on the first start of a version,
// so Settings → Release notes can say when this device took the version it names and what it ran before.
noteBuildSeen(deviceStorage(), APP_VERSION, new Date())

// A window closes on a click outside it only when the press and the release were both outside it:
// a drag that starts inside (a signature off the pad's edge, a text selection) no longer closes it.
installModalBackdropGuard()

// The app never reloads itself over words someone typed (`typedText.ts`). Watching starts here, before
// anything can be typed, so every reload that asks finds the fields a person has typed into.
watchTypedText()

// A deploy replaces all hashed assets; when Vite's preload helper hits a stale-chunk 404
// mid-navigation, reload once (guarded) for the fresh build instead of white-screening.
// The route boundary (RouteChunkBoundary) handles the import()-rejection variant, and draws
// "Updating app…" over what this cancelled throw leaves behind: the lazy page resolves to nothing.
window.addEventListener('vite:preloadError', (event) => {
  if (
    startChunkRecoveryReload(
      Date.now(),
      typeof sessionStorage !== 'undefined' ? sessionStorage : null,
      hardReloadFromRoot,
    )
  ) {
    event.preventDefault()
  }
})

// Invite emails land on /accept-invite with `#access_token=…&type=invite`. supabase-js consumes
// and clears that hash asynchronously (after this module body), so remember the arrival now:
// /accept-invite only offers the set-password form to a session that came in through the invite.
markInvitePendingFromHash(window.location.hash, safeSessionStorage())

// Before the router adds its own listener, so a save that is still out can hold the browser's Back.
installHoldBack()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter
      future={{
        // Keep false: v7_startTransition can leave router context (Outlet, useSearchParams) one
        // transition behind the real URL until a full reload — see remix-run/react-router#12546, #12552.
        v7_startTransition: false,
        v7_relativeSplatPath: true,
      }}
    >
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
