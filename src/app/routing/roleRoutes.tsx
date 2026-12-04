import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { Building2, FileText, Files, LayoutDashboard, Shield, Users } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import type { UserRole } from '../auth/types'
import { DashboardPage } from '../shared/DashboardPage'
import { JobsPage } from '../shared/JobsPage'
import { SourcingJobBatchesPage } from '../shared/SourcingJobBatchesPage'
import { KanbanBoardPage } from '../shared/KanbanBoardPage'
import { CandidateDetailsPage } from '../shared/CandidateDetailsPage'
import { BriefReviewPage } from '../shared/BriefReviewPage'
import { NewJobRequestPage } from '../shared/NewJobRequestPage'
import { JobsWithCandidatesPage } from '../shared/JobsWithCandidatesPage'
import { AdminCompaniesPage } from '../roles/admin/AdminCompaniesPage'
import { ClientsPage } from '../shared/ClientsPage'
import { AdminClientRequestsPage } from '../roles/admin/AdminClientRequestsPage'
import { AdminSystemAdminsPage } from '../roles/admin/AdminSystemAdminsPage'
// import { CompanyBenefitsPage } from '../roles/company/CompanyBenefitsPage' // temporarily disabled: Company benefits
import { CompanyDocumentsPage } from '../roles/company/CompanyDocumentsPage'
import { RecruiterJobRequestsPage } from '../roles/recruiter/RecruiterJobRequestsPage'
import { RecruiterInterviewPrepPage } from '../roles/recruiter/RecruiterInterviewPrepPage'
import { RecruiterInterviewReviewPage } from '../roles/recruiter/RecruiterInterviewReviewPage'
import { RecruiterOfferPage } from '../roles/recruiter/RecruiterOfferPage'
import { PrepSheetDocumentPage } from '../shared/prepSheet/PrepSheetDocumentPage'

export type NavItem = {
  label: string
  to: string
  icon: ReactNode
}

export type NavGroup = {
  label: string
  icon: ReactNode
  children: NavItem[]
}

export type NavEntry = { type: 'item'; item: NavItem } | { type: 'group'; group: NavGroup }

export type AppRoute = {
  path: string
  element: ReactNode
  roles: UserRole[]
  nav?: NavItem
}

/** Only these auth users see LinkedIn Batches (nav + route). */
const LINKEDIN_BATCHES_AUTH_USER_IDS = new Set(
  ['f9e2264f-79f1-4a43-b14b-598d59438f7d', '9229bf23-30a7-4bf4-bd85-43a1baf486be'].map((id) => id.toLowerCase()),
)

export function canUserAccessLinkedInBatches(authUserId: string | undefined | null): boolean {
  const id = authUserId?.trim().toLowerCase()
  if (!id) return false
  return LINKEDIN_BATCHES_AUTH_USER_IDS.has(id)
}

function LinkedInBatchesRouteGate({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  if (!user?.id) return <Navigate to="/dashboard" replace />
  if (user.role === 'company' || user.role === 'company_member') {
    return <Navigate to="/jobs" replace />
  }
  if (!canUserAccessLinkedInBatches(user.id)) {
    return <Navigate to="/dashboard" replace />
  }
  return <>{children}</>
}

const routes: AppRoute[] = [
  {
    path: 'dashboard',
    element: <DashboardPage />,
    roles: ['admin', 'company', 'company_member', 'recruiter'],
    nav: { label: 'Dashboard', to: '/dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
  },
  {
    path: 'requests/new',
    element: <NewJobRequestPage />,
    roles: ['admin', 'recruiter'],
    nav: { label: 'Job Request', to: '/requests/new', icon: <FileText className="h-4 w-4" /> },
  },
  {
    path: 'jobs',
    element: <JobsPage />,
    roles: ['admin', 'company', 'company_member', 'recruiter'],
    nav: { label: 'Jobs', to: '/jobs', icon: <LayoutDashboard className="h-4 w-4" /> },
  },
  {
    path: 'sourcing/jobs/batches',
    element: (
      <LinkedInBatchesRouteGate>
        <SourcingJobBatchesPage />
      </LinkedInBatchesRouteGate>
    ),
    roles: ['admin', 'company', 'company_member', 'recruiter'],
    nav: { label: 'LinkedIn Batches', to: '/sourcing/jobs/batches', icon: <FileText className="h-4 w-4" /> },
  },
  {
    path: 'candidates',
    element: <KanbanBoardPage />,
    roles: ['admin', 'company', 'company_member', 'recruiter'],
    nav: { label: 'Candidates', to: '/candidates', icon: <Users className="h-4 w-4" /> },
  },
  {
    path: 'candidates/brief-review',
    element: <BriefReviewPage />,
    roles: ['admin', 'recruiter'],
    nav: undefined,
  },
  {
    path: 'candidates/:candidateId',
    element: <CandidateDetailsPage />,
    roles: ['admin', 'company', 'company_member', 'recruiter'],
    nav: undefined,
  },
  {
    path: 'prep-sheets/:candidateId/:sheetId',
    element: <PrepSheetDocumentPage />,
    roles: ['admin', 'company', 'company_member', 'recruiter'],
    nav: undefined,
  },
  {
    path: 'candidates/jobs-with-candidates',
    element: <JobsWithCandidatesPage />,
    roles: ['admin'],
    nav: undefined,
  },
  // temporarily disabled: Company benefits
  // {
  //   path: 'company/benefits',
  //   element: <CompanyBenefitsPage />,
  //   roles: ['company', 'company_member'],
  //   nav: { label: 'Benefits', to: '/company/benefits', icon: <Gift className="h-4 w-4" /> },
  // },
  {
    path: 'company/documents',
    element: <CompanyDocumentsPage />,
    roles: ['company', 'company_member'],
    nav: { label: 'Documents', to: '/company/documents', icon: <Files className="h-4 w-4" /> },
  },
  {
    path: 'admin/client-requests',
    element: <AdminClientRequestsPage />,
    roles: ['admin'],
    nav: { label: 'Client Requests', to: '/admin/client-requests', icon: <FileText className="h-4 w-4" /> },
  },
  {
    path: 'client-requests',
    element: <AdminClientRequestsPage />,
    roles: ['company', 'company_member'],
    nav: {
      label: 'My requests',
      to: '/client-requests/history',
      icon: <FileText className="h-4 w-4" />,
    },
  },
  {
    path: 'client-requests/history',
    element: <AdminClientRequestsPage />,
    roles: ['company', 'company_member'],
    nav: undefined,
  },
  {
    path: 'clients',
    element: <ClientsPage />,
    roles: ['admin', 'recruiter'],
    nav: { label: 'Clients', to: '/clients', icon: <Building2 className="h-4 w-4" /> },
  },
  {
    path: 'clients/:companyId',
    element: <ClientsPage />,
    roles: ['admin', 'recruiter'],
    nav: undefined,
  },
  {
    path: 'admin/companies',
    element: <AdminCompaniesPage />,
    roles: ['admin'],
    nav: { label: 'Companies', to: '/admin/companies', icon: <Building2 className="h-4 w-4" /> },
  },
  {
    path: 'admin/system-admins',
    element: <AdminSystemAdminsPage />,
    roles: ['admin'],
    nav: { label: 'System Admins', to: '/admin/system-admins', icon: <Shield className="h-4 w-4" /> },
  },

  {
    path: 'recruiter/requests/new',
    element: <RecruiterJobRequestsPage />,
    roles: ['recruiter'],
    nav: undefined,
  },
  {
    path: 'recruiter/interview-prep',
    element: <RecruiterInterviewPrepPage />,
    roles: ['recruiter'],
    nav: undefined,
  },
  {
    path: 'recruiter/interviews/review',
    element: <RecruiterInterviewReviewPage />,
    roles: ['recruiter'],
    nav: undefined,
  },
  {
    path: 'recruiter/offers/new',
    element: <RecruiterOfferPage />,
    roles: ['recruiter'],
    nav: { label: 'Offer', to: '/recruiter/offers/new', icon: <FileText className="h-4 w-4" /> },
  },
]

const defaultPathByRole: Record<UserRole, string> = {
  admin: '/dashboard',
  company: '/jobs',
  company_member: '/jobs',
  recruiter: '/dashboard',
}

export const roleRoutes = {
  routes: () => routes,
  defaultPath: (role?: UserRole) => (role ? defaultPathByRole[role] : '/login'),
}

export function useNavItems(): NavEntry[] {
  const { user } = useAuth()
  const role = user?.role
  if (!role) return []

  const result: NavEntry[] = []

  for (const r of routes) {
    if (!r.nav || !r.roles.includes(role)) continue
    if (r.path === 'dashboard' && (role === 'company' || role === 'company_member')) {
      continue
    }
    if (r.path === 'sourcing/jobs/batches') {
      if (role === 'company' || role === 'company_member') continue
      if (!canUserAccessLinkedInBatches(user?.id)) continue
    }

    if (r.path === 'candidates') {
      if (role === 'admin') {
        // { label: 'Job applicants', to: '/candidates', icon: <Users className="h-4 w-4" /> },
        result.push({
          type: 'item',
          item: {
            label: 'Candidates',
            to: '/candidates/jobs-with-candidates',
            icon: <Users className="h-4 w-4" />,
          },
        })
      } else {
        result.push({ type: 'item', item: r.nav })
      }
      continue
    }

    if (role === 'admin' && ['admin/companies', 'admin/system-admins'].includes(r.path)) {
      const existing = result.find((e) => e.type === 'group' && e.group.label === 'Management')
      const item: NavItem = { label: r.nav.label, to: r.nav.to, icon: r.nav.icon }
      if (existing && existing.type === 'group') {
        existing.group.children.push(item)
      } else {
        result.push({
          type: 'group',
          group: {
            label: 'Management',
            icon: <Shield className="h-4 w-4" />,
            children: [item],
          },
        })
      }
      continue
    }

    result.push({ type: 'item', item: r.nav })
  }

  return result
}

