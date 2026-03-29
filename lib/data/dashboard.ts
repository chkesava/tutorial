import { cache } from 'react'
import { createServerClient } from '@/lib/supabase/server'

export type DashboardData = {
  org: {
    id: string
    name: string
    plan: string
  }
  projects: Array<{
    id: string
    name: string
    status: 'active' | 'paused' | 'archived'
    updated_at: string
  }>
  metrics: {
    activeUsers: number
    mrrCents: number
  }
}

export const getOrgContext = cache(async (orgId: string) => {
  const supabase = await createServerClient()
  const { data, error } = await supabase
    .from('organizations')
    .select('id, name, plan')
    .eq('id', orgId)
    .single()

  if (error) throw error
  return data
})

export const getDashboardData = cache(async (orgId: string): Promise<DashboardData> => {
  const supabase = await createServerClient()

  const [orgRes, projectsRes, metricsRes] = await Promise.all([
    getOrgContext(orgId),
    supabase
      .from('projects')
      .select('id, name, status, updated_at')
      .eq('org_id', orgId)
      .order('updated_at', { ascending: false })
      .range(0, 19),
    supabase
      .from('org_metrics')
      .select('active_users, mrr_cents')
      .eq('org_id', orgId)
      .single(),
  ])

  if (projectsRes.error) throw projectsRes.error
  if (metricsRes.error) throw metricsRes.error

  return {
    org: orgRes,
    projects: projectsRes.data ?? [],
    metrics: {
      activeUsers: metricsRes.data.active_users,
      mrrCents: metricsRes.data.mrr_cents,
    },
  }
})
