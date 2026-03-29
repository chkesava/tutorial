import { Suspense } from 'react'
import { getDashboardData } from '@/lib/data/dashboard'
import { DashboardClient } from '@/components/dashboard-client'

export const revalidate = 30

type DashboardPageProps = {
  searchParams: Promise<{ orgId?: string }>
}

async function DashboardContent({ orgId }: { orgId: string }) {
  const data = await getDashboardData(orgId)
  return <DashboardClient data={data} />
}

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const { orgId = '' } = await searchParams

  if (!orgId) {
    return <div className="p-6">Missing orgId query parameter.</div>
  }

  return (
    <main className="p-6 space-y-6">
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <Suspense fallback={<div className="animate-pulse">Loading dashboard...</div>}>
        <DashboardContent orgId={orgId} />
      </Suspense>
    </main>
  )
}
