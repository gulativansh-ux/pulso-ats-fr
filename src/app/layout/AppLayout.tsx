import { ChevronDown, LogOut, Menu, X } from 'lucide-react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { LogoMark } from '../components/brand/LogoMark'
import { Avatar } from '../components/ui/Avatar'
import { useAuth } from '../auth/AuthContext'
import { isCompanyScopedRole, type UserRole } from '../auth/types'
import { JobRequestsBell } from '../jobRequests/JobRequestsBell'
import { ThemeToggle } from '../theme/ThemeToggle'
import { useTheme } from '../theme/ThemeContext'
import type { NavEntry } from '../routing/roleRoutes'
import { useNavItems } from '../routing/roleRoutes'
import { BRAND_NAME } from '../config/brandConfig'
import { LinkedInCookieExpiredBanner } from '../shared/LinkedInCookieExpiredBanner'
import { cn } from '../ui/cn'
import {
  PageHeaderActionsToolbarSlot,
  PageHeaderTitleAddonSlot,
  PageHeaderTitleLeadingSlot,
  PageHeaderToolbarProvider,
} from './PageHeaderToolbar'

function getPageTitle(pathname: string) {
  const map: Record<string, string> = {
    '/dashboard': 'Dashboard',
    '/jobs': 'Jobs',
    '/sourcing/jobs/batches': 'LinkedIn Batches',
    '/candidates': 'Candidates',
    '/candidates/jobs-with-candidates': 'Candidates',
    '/requests/new': 'Job Request',
    '/admin/client-requests': 'Client Requests',
    '/client-requests': 'Client Requests',
    '/client-requests/history': 'My requests',
    '/clients': 'Clients',
    '/admin/companies': 'Companies',
    '/admin/system-admins': 'System Admins',
    '/company/clients': 'Clients',
    '/company/team': 'Team',
    // '/company/benefits': 'Benefits', // temporarily disabled: Company benefits
    '/company/documents': 'Documents',
    '/recruiter/interview-prep': 'Interview Prep Sheet',
    '/recruiter/interviews/review': 'Interview Review',
    '/recruiter/offers/new': 'Offer Letter',
  }
  if (/^\/candidates\/(\d+|new)/.test(pathname)) return 'Candidate details'
  if (/^\/clients\/\d+/.test(pathname)) return 'Clients'
  return map[pathname] ?? BRAND_NAME
}

export function AppLayout() {
  const { user, logout } = useAuth()
  const nav = useNavItems()
  const location = useLocation()
  const [mobileOpen, setMobileOpen] = useState(false)
  const showCookieBanner =
    user?.role != null && !isCompanyScopedRole(user.role as UserRole)

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  const pageTitle = getPageTitle(location.pathname)

  return (
    <div className="app-shell">
      <aside className="sidebar sidebar--desktop">
        <SidebarContent
          nav={nav}
          userId={user?.id}
          name={user?.name}
          email={user?.email}
          onLogout={logout}
        />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="scrim" onClick={() => setMobileOpen(false)} aria-hidden />
          <aside className="sidebar absolute inset-y-0 left-0 z-[51] w-[min(280px,85vw)]">
            <SidebarContent
              nav={nav}
              userId={user?.id}
              name={user?.name}
              email={user?.email}
              onLogout={logout}
              onNavigate={() => setMobileOpen(false)}
              headerAction={
                <button type="button" onClick={() => setMobileOpen(false)} aria-label="Close menu">
                  <X size={20} />
                </button>
              }
            />
          </aside>
        </div>
      )}

      <div className="main">
        <PageHeaderToolbarProvider>
        <header className="page-header">
          <button
            type="button"
            className="page-header-menu-btn"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
          >
            <Menu size={20} aria-hidden />
          </button>
          <PageHeaderTitleLeadingSlot />
          <h1 className="page-header-title">
            {pageTitle}
            <PageHeaderTitleAddonSlot />
          </h1>
          <div className="page-header-spacer" />
          <div className="page-header-actions">
            <PageHeaderActionsToolbarSlot />
            <ThemeToggle />
            <JobRequestsBell />
            {user ? (
              <>
                <div
                  className="page-header-account"
                  title={user.email ?? user.name}
                  aria-label={user.name ?? 'Signed in user'}
                >
                  <Avatar name={user.name ?? 'User'} id={user.id} size="sm" />
                  <span className="page-header-account-label">{user.name ?? 'User'}</span>
                </div>
                <button
                  type="button"
                  className="page-header-logout"
                  onClick={logout}
                  aria-label="Log out"
                >
                  <LogOut size={15} aria-hidden />
                  <span>Logout</span>
                </button>
              </>
            ) : null}
          </div>
        </header>

        <LinkedInCookieExpiredBanner enabled={showCookieBanner} />

        <main className="page-body app-main">
          <Outlet />
        </main>
        </PageHeaderToolbarProvider>
      </div>
    </div>
  )
}

function SidebarBrand({ action }: { action?: React.ReactNode }) {
  const { theme } = useTheme()
  return (
    <div className="sidebar-brand-block">
      {action ? <div className="sidebar-brand-action">{action}</div> : null}
      <div className="sidebar-brand">
        <LogoMark fluid variant={theme === 'light' ? 'light' : 'gradient'} />
      </div>
    </div>
  )
}

function SidebarContent({
  nav,
  userId,
  name,
  email,
  onLogout,
  onNavigate,
  headerAction,
}: {
  nav: NavEntry[]
  userId?: string
  name?: string
  email?: string
  onLogout: () => void
  onNavigate?: () => void
  headerAction?: React.ReactNode
}) {
  const location = useLocation()

  return (
    <div className="sidebar-inner">
      <SidebarBrand action={headerAction} />

      <nav className="sidebar-nav" aria-label="Main navigation">
        {nav.map((entry, idx) =>
          entry.type === 'item' ? (
            <NavLink
              key={entry.item.to}
              to={entry.item.to}
              end
              onClick={onNavigate}
              className={({ isActive }) => cn('nav-item', isActive && 'active')}
            >
              <span className="nav-icon">{entry.item.icon}</span>
              <span className="nav-item-label">{entry.item.label}</span>
            </NavLink>
          ) : (
            <NavGroupEntry
              key={`group-${idx}-${entry.group.label}`}
              group={entry.group}
              onNavigate={onNavigate}
              pathname={location.pathname}
            />
          ),
        )}
      </nav>

      {name ? (
        <div className="sidebar-user">
          <Avatar name={name} id={userId} size="md" />
          <div className="sidebar-user-info">
            <div className="sidebar-user-name">{name}</div>
            <div className="sidebar-user-email">{email}</div>
          </div>
          <button
            type="button"
            className="sidebar-user-logout"
            onClick={onLogout}
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut size={16} />
          </button>
        </div>
      ) : null}
    </div>
  )
}

function NavGroupEntry({
  group,
  onNavigate,
  pathname,
}: {
  group: {
    label: string
    icon: React.ReactNode
    children: Array<{ label: string; to: string; icon: React.ReactNode }>
  }
  onNavigate?: () => void
  pathname: string
}) {
  const hasActiveChild = group.children.some(
    (c) => pathname === c.to || pathname.startsWith(`${c.to}/`),
  )
  const [expanded, setExpanded] = useState(hasActiveChild)

  useEffect(() => {
    if (hasActiveChild) setExpanded(true)
  }, [hasActiveChild])

  return (
    <div className="nav-group">
      <button
        type="button"
        className={cn(
          'nav-item nav-item-parent',
          expanded && 'nav-item-parent-open',
        )}
        onClick={() => setExpanded((e) => !e)}
        aria-expanded={expanded}
      >
        <span className="nav-icon">{group.icon}</span>
        <span className="nav-item-label">{group.label}</span>
        <span className="nav-item-chevron">
          <ChevronDown
            size={14}
            style={{
              transform: expanded ? 'rotate(0deg)' : 'rotate(-90deg)',
              transition: 'transform 120ms ease',
            }}
          />
        </span>
      </button>
      {expanded ? (
        <div className="nav-sub">
          {group.children.map((child) => (
            <NavLink
              key={child.to}
              to={child.to}
              end={child.to === '/candidates'}
              onClick={onNavigate}
              className={({ isActive }) => cn('nav-item', isActive && 'active')}
            >
              <span className="nav-icon">{child.icon}</span>
              <span className="nav-item-label">{child.label}</span>
            </NavLink>
          ))}
        </div>
      ) : null}
    </div>
  )
}
