import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { ChevronDown, Menu, X } from 'lucide-react'
import UserMenu from './UserMenu'
import { Alert } from '../components/ui/Alert'
import { useAuth } from '../features/auth/useAuth'
import { vi } from '../i18n/vi'

const links = [
  { to: '/', label: 'Trang chủ', end: true },
  { to: '/goi-y', label: 'Gợi ý món' },
  { to: '/restaurants', label: vi.nav.restaurants },
  { to: '/community', label: vi.nav.community },
]

function navClass({ isActive }) {
  return `inline-flex min-h-11 items-center border-b-[3px] px-1 font-medium no-underline ${
    isActive ? 'border-lemon-gold' : 'border-transparent hover:border-border'
  }`
}

export default function AppLayout() {
  const [menuState, setMenuState] = useState({ open: false, path: '' })
  const location = useLocation()
  const { profileError } = useAuth()
  // Menu tự đóng khi đổi trang.
  const menuOpen = menuState.open && menuState.path === location.pathname
  const closeMenu = () => setMenuState({ open: false, path: '' })

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-white focus:px-4 focus:py-2">
        {vi.nav.skip}
      </a>
      <header className="relative z-30 border-b border-border bg-white">
        <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-4 px-5 py-3 md:px-10">
          <Link to="/" className="font-serif text-xl font-semibold text-jungle-green no-underline">
            {vi.brand}<span className="text-lemon-gold">?</span>
          </Link>
          <nav aria-label={vi.nav.main} className="hidden items-center gap-8 md:flex">
            {links.map((l) => l.to === '/goi-y' ? (
              <div key={l.to} className="group relative flex items-center">
                <NavLink to={l.to} className={navClass}>{l.label} <ChevronDown aria-hidden="true" className="ml-1 size-4" /></NavLink>
                <div className="invisible absolute left-0 top-full z-40 min-w-44 rounded-card border border-border bg-white p-2 opacity-0 shadow-lg transition-opacity group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
                  <Link className="block rounded-control px-3 py-2 hover:bg-surface" to="/goi-y">Khám phá</Link>
                  <Link className="block rounded-control px-3 py-2 hover:bg-surface" to="/goi-y?tab=nguyen-lieu">Nguyên liệu</Link>
                </div>
              </div>
            ) : <NavLink key={l.to} to={l.to} end={l.end} className={navClass}>{l.label}</NavLink>)}
          </nav>
          <div className="flex items-center gap-2">
            <UserMenu />
            <button
              type="button"
              className="inline-flex size-11 items-center justify-center rounded-control border border-border md:hidden"
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              aria-label={menuOpen ? vi.nav.closeMenu : vi.nav.openMenu}
              onClick={() => setMenuState(menuOpen ? { open: false, path: '' } : { open: true, path: location.pathname })}
            >
              {menuOpen ? <X aria-hidden="true" strokeWidth={1.5} /> : <Menu aria-hidden="true" strokeWidth={1.5} />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <div id="mobile-menu" className="border-t border-border px-5 pb-3 md:hidden">
            <nav aria-label={vi.nav.main} className="flex flex-col py-2">
              {links.map((l) => l.to === '/goi-y' ? (
                <div key={l.to} className="flex flex-col">
                  <NavLink to="/goi-y" className={navClass} onClick={closeMenu}>Gợi ý món · Khám phá</NavLink>
                  <NavLink to="/goi-y?tab=nguyen-lieu" className={navClass} onClick={closeMenu}>Gợi ý món · Nguyên liệu</NavLink>
                </div>
              ) : <NavLink key={l.to} to={l.to} end={l.end} className={navClass} onClick={closeMenu}>{l.label}</NavLink>)}
            </nav>
          </div>
        )}
      </header>
      <main id="main" className={`mx-auto w-full max-w-[1240px] flex-1 px-5 md:px-10 ${location.pathname === '/' ? 'py-0' : 'py-10'}`}>
        {profileError && (
          <Alert tone="warning" className="mb-6">
            {profileError === 'missing' ? vi.auth.missingProfile : vi.auth.profileLoadFailed}
          </Alert>
        )}
        <Outlet />
      </main>
      <footer className="border-t border-border bg-white text-ink-muted">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm md:px-10"><span className="font-serif text-lg font-semibold text-jungle-green">Hôm nay ăn gì?</span><span>{vi.footer}</span></div>
      </footer>
    </div>
  )
}
