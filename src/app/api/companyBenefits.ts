import { apiJson } from './client'

export type CompanyBenefitItem = {
  key?: string
  label: string
  description?: string | null
  value?: number | string | null
  unit?: string | null
  icon?: string | null
  color?: string | null
  enabled?: boolean
}

export type CompanyBenefitsResponse = {
  company_id: number
  is_default: boolean
  updated_at: string | null
  benefits: CompanyBenefitItem[]
}

export type UpdateCompanyBenefitsBody = {
  benefits: CompanyBenefitItem[]
}

export async function getCompanyBenefits(
  companyId: number,
): Promise<CompanyBenefitsResponse> {
  return apiJson<CompanyBenefitsResponse>(
    `/companies/${encodeURIComponent(String(companyId))}/benefits`,
  )
}

export async function updateCompanyBenefits(
  companyId: number,
  body: UpdateCompanyBenefitsBody,
): Promise<CompanyBenefitsResponse> {
  return apiJson<CompanyBenefitsResponse>(
    `/companies/${encodeURIComponent(String(companyId))}/benefits`,
    {
      method: 'PUT',
      body: JSON.stringify(body),
    },
  )
}

export const BENEFIT_ICON_OPTIONS = [
  'gift',
  'calendar',
  'health',
  'cash',
  'sparkles',
] as const

export const BENEFIT_COLOR_OPTIONS = [
  'emerald',
  'amber',
  'blue',
  'violet',
  'indigo',
  'sky',
] as const

export const MAX_COMPANY_BENEFITS = 50
