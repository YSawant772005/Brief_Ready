import { ArrowRight, MessageSquareText, Plus } from 'lucide-react'
import { useEffect, useSyncExternalStore } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { api, serverWake } from '../api/client'

function LandingFooter() {
  return (
    <footer className="border-t border-zinc-200 bg-white text-zinc-500">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))]">
          <div>
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-[16px] font-bold tracking-tight text-zinc-950"
            >
              <span
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-xs"
                aria-hidden
              >
                <MessageSquareText size={14} />
              </span>
              <span>BriefReady</span>
            </Link>
            <p className="mt-3 max-w-xs text-[13.5px] leading-relaxed text-zinc-500">
              Turn messy client messages into quote-verified briefs, 1-to-1 follow-up chats, and
              grounded studio answers.
            </p>
          </div>

          <div>
            <h3 className="text-[12px] font-semibold tracking-wide text-zinc-950 uppercase">
              Product
            </h3>
            <ul className="mt-3 space-y-2 text-[13.5px]">
              <li>
                <Link to="/new" className="transition-colors hover:text-zinc-950">
                  New request
                </Link>
              </li>
              <li>
                <Link to="/projects" className="transition-colors hover:text-zinc-950">
                  Projects
                </Link>
              </li>
              <li>
                <Link to="/rag" className="transition-colors hover:text-zinc-950">
                  Knowledge Base
                </Link>
              </li>
              <li>
                <a href="#features" className="transition-colors hover:text-zinc-950">
                  Features
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-[12px] font-semibold tracking-wide text-zinc-950 uppercase">
              Capabilities
            </h3>
            <ul className="mt-3 space-y-2 text-[13.5px]">
              <li>Quote-Locked Verification</li>
              <li>Freelancer Market Value</li>
              <li>Final Requirements PDF / SOW</li>
              <li>1-to-1 Chat &amp; Hybrid RAG</li>
            </ul>
          </div>

          <div>
            <h3 className="text-[12px] font-semibold tracking-wide text-zinc-950 uppercase">
              Privacy
            </h3>
            <p className="mt-3 text-[13px] leading-relaxed text-zinc-500">
              No sign-in required. Every confirmed line traces back to exact client quotes, and
              workspace data expires after 30 days.
            </p>
            <Link
              to="/new"
              className="mt-3.5 inline-flex items-center gap-1 text-[13px] font-semibold text-zinc-950 hover:underline"
            >
              Start free
              <ArrowRight size={13} aria-hidden />
            </Link>
          </div>
        </div>

        <div className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200/80 pt-6 text-[12.5px] text-zinc-400">
          <p>© {new Date().getFullYear()} BriefReady</p>
          <p>Never present an assumption as a confirmed client requirement.</p>
        </div>
      </div>
    </footer>
  )
}

export function Layout() {
  const waking = useSyncExternalStore(serverWake.subscribe, serverWake.isWaking)
  const { pathname } = useLocation()
  const isLanding = pathname === '/'

  useEffect(() => {
    // Wakes a sleeping host before the first real request.
    api.health().catch(() => {})
  }, [])

  useEffect(() => {
    window.scrollTo?.(0, 0)
  }, [pathname])

  const navLink = ({ isActive }: { isActive: boolean }) =>
    `rounded-lg px-3 py-1.5 text-[13.5px] font-semibold transition-colors ${
      isActive ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
    }`

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip">
      {/* App-Wide Floating Ambient Light Orbs */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="animate-orb-wide absolute -top-28 -left-24 h-96 w-96 rounded-full bg-blue-400/12 blur-3xl" />
        <div
          className="animate-orb-wide absolute top-1/4 -right-28 h-[26rem] w-[26rem] rounded-full bg-indigo-400/12 blur-3xl"
          style={{ animationDelay: '-4.5s' }}
        />
        <div
          className="animate-orb-wide absolute -bottom-32 left-1/3 h-80 w-80 rounded-full bg-emerald-400/10 blur-3xl"
          style={{ animationDelay: '-9s' }}
        />
      </div>

      <a href="#main" className="sr-only focus:not-sr-only focus:block focus:bg-surface focus:p-3">
        Skip to content
      </a>

      {/* Frosted Stripe / Apple Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex h-15 max-w-[1440px] items-center gap-3 px-4 sm:px-6">
          <Link
            to="/"
            className="group tap mr-auto flex items-center gap-2.5 text-[16.5px] font-extrabold tracking-tight text-slate-950"
          >
            <span
              className="animate-float-badge flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/30 transition-transform duration-200 group-hover:scale-110"
              aria-hidden
            >
              <MessageSquareText size={15} />
            </span>
            <span>BriefReady</span>
          </Link>

          <nav aria-label="Primary" className="flex items-center gap-1">
            {isLanding && (
              <>
                <a
                  href="#features"
                  className="hidden rounded-lg px-3 py-1.5 text-[13.5px] font-medium text-zinc-500 transition-colors hover:text-zinc-950 md:inline-flex"
                >
                  Features
                </a>
                <a
                  href="#example"
                  className="hidden rounded-lg px-3 py-1.5 text-[13.5px] font-medium text-zinc-500 transition-colors hover:text-zinc-950 md:inline-flex"
                >
                  Example
                </a>
              </>
            )}
            <NavLink to="/projects" className={navLink}>
              Projects
            </NavLink>
            <NavLink to="/rag" className={navLink}>
              <span className="hidden sm:inline">Knowledge Base</span>
              <span className="sm:hidden">Docs</span>
            </NavLink>
            <Link to="/new" className="btn-primary ml-2 py-1.5 px-3.5 text-[13px]">
              {!isLanding && <Plus size={14} aria-hidden />}
              <span>{isLanding ? 'Start free' : 'New request'}</span>
            </Link>
          </nav>
        </div>
      </header>

      <div role="status">
        {waking && (
          <p className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-[13.5px] text-amber-900 sm:px-6">
            Waking the server. This can take up to a minute.
          </p>
        )}
      </div>

      <main id="main" tabIndex={-1} key={pathname} className="animate-page-enter flex-1">
        <Outlet />
      </main>

      {isLanding ? (
        <LandingFooter />
      ) : (
        <footer className="mt-auto border-t border-zinc-200/80 bg-white px-4 py-4 text-[12.5px] text-zinc-400 sm:px-6">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
            <span className="font-medium text-zinc-600">BriefReady</span>
            <nav aria-label="Footer" className="flex flex-wrap items-center gap-5">
              <Link to="/" className="transition-colors hover:text-zinc-950">
                Home
              </Link>
              <Link to="/new" className="transition-colors hover:text-zinc-950">
                New request
              </Link>
              <Link to="/projects" className="transition-colors hover:text-zinc-950">
                Projects
              </Link>
              <Link to="/rag" className="transition-colors hover:text-zinc-950">
                Knowledge Base
              </Link>
            </nav>
            <span>© {new Date().getFullYear()}</span>
          </div>
        </footer>
      )}
    </div>
  )
}
