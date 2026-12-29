import { useEffect, useSyncExternalStore } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { api, serverWake } from '../api/client'

export function Layout() {
  const waking = useSyncExternalStore(serverWake.subscribe, serverWake.isWaking)
  const { pathname } = useLocation()

  useEffect(() => {
    // Wakes a sleeping host before the first real request.
    api.health().catch(() => {})
  }, [])

  useEffect(() => {
    window.scrollTo?.(0, 0)
  }, [pathname])

  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:block focus:bg-surface focus:p-3">
        Skip to content
      </a>
      <header className="flex h-14 items-center gap-4 border-b border-line bg-surface px-4 sm:gap-6 sm:px-6">
        <Link to="/" className="tap mr-auto flex items-center text-[17px] font-bold">
          BriefReady
        </Link>
        <Link to="/projects" className="btn-text">
          Projects
        </Link>
        <Link to="/" className="btn-text">
          New request
        </Link>
      </header>
      <div role="status">
        {waking && (
          <p className="border-b border-unclear bg-unclear-bg px-4 py-2 sm:px-6">
            Waking the server. This can take up to a minute.
          </p>
        )}
      </div>
      <main id="main" tabIndex={-1}>
        <Outlet />
      </main>
    </>
  )
}
