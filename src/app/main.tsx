// Global styles first: they declare the cascade layer order (reset < base < ui).
import '@/styles/main.scss'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { persistQueryClient } from '@tanstack/react-query-persist-client'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import { supabase } from '@/lib/supabase'
import { meQuery, refreshMe, type Me } from '@/features/auth/me'
import { dropSession, sessionUser } from '@/features/auth/session'
import { applyTheme } from '@/features/profile/theme'
import { FullScreenSpinner } from '@/ui/Spinner'
import { AppErrorBoundary } from '@/features/errors/components/AppErrorBoundary'
import { ErrorScreen } from '@/features/errors/components/ErrorScreen'
import { NotFoundScreen } from '@/features/errors/components/NotFoundScreen'
import { reloadForUpdate } from '@/features/errors/chunk'
import { PERSIST_OPTIONS } from '@/features/sync/persist'
import { startSync, syncNow } from '@/features/sync/outbox'
import { startPwa } from './pwa'
// Catches the browser's install event before React mounts (see features/install).
import '@/features/install/state'
import { routeTree } from './routeTree.gen'

applyTheme()
// A phone on an old version asks for code files a new one replaced: reload once to get it.
window.addEventListener('vite:preloadError', (e) => {
  if (reloadForUpdate()) e.preventDefault()
})
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme())

// Data counts as fresh for 30 s: going back to a screen shows it at once without refetching.
// Every change invalidates what it touches, so edits still show right away. Screens are kept
// for a day (and saved on the phone) so the app opens and works without signal.
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30_000, gcTime: 24 * 60 * 60_000 } },
})

const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: 'intent',
  defaultPendingComponent: () => <FullScreenSpinner />,
  // A screen that breaks shows this inside the app (menus stay), in Spanish, with a way to report it.
  defaultErrorComponent: ({ error, reset }) => (
    <ErrorScreen error={error} onRetry={() => { reset(); void router.invalidate() }} />
  ),
  defaultNotFoundComponent: () => <NotFoundScreen />,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
  // Route options read by the app shell.
  interface StaticDataRouteOption {
    /** Hide the phone header and bottom navigation (the page brings its own bars). */
    immersive?: boolean
    /** The page fills the content area and scrolls inside itself (a chat): no room left below. */
    fill?: boolean
  }
}

// Any sign-in, sign-out or user change refreshes who "me" is and re-runs route guards.
// Deferred with setTimeout: Supabase holds its auth lock while running this callback, so
// calling Supabase from inside it (fetching "me") would wait forever and freeze sign-in.
supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
    // Supabase also says SIGNED_IN every time the app comes back to the screen (after the
    // camera, WhatsApp, another app). Same person: nothing to refresh, only send what waits.
    const known = queryClient.getQueryData<Me | null>(meQuery.queryKey)
    if (event === 'SIGNED_IN' && known && session?.user.id === known.userId) {
      syncNow()
      return
    }
    setTimeout(() => {
      void (event === 'SIGNED_OUT' ? dropSession(queryClient) : refreshMe(queryClient))
        .catch(() => null)
        .then(() => router.invalidate())
      if (event === 'SIGNED_IN') syncNow() // changes left waiting for a session
    }, 0)
  }
})

// Back to the app after a while: if the session went away meanwhile (cleared, signed out
// elsewhere), the guards send to sign-in instead of leaving screens loading forever.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return
  void sessionUser().then((user) => {
    if (user === null && queryClient.getQueryData(meQuery.queryKey)) void router.invalidate()
  })
})

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Missing #root element')

// Restore the saved screens before the first route guard runs: without signal the guard
// would otherwise wait for the network forever.
async function start(root: HTMLElement) {
  const [, restored] = persistQueryClient({ queryClient, ...PERSIST_OPTIONS })
  await restored.catch(() => null)
  void startSync(queryClient)
  startPwa()
  createRoot(root).render(
    <StrictMode>
      <AppErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </AppErrorBoundary>
    </StrictMode>,
  )
}
void start(rootElement)
