'use client'

import { memo, useMemo } from 'react'
import type { DashboardData } from '@/lib/data/dashboard'
import { ActivityFeed } from '@/components/activity-feed'

function DashboardClientImpl({ data }: { data: DashboardData }) {
  const activeProjects = useMemo(
    () => data.projects.filter((project) => project.status === 'active'),
    [data.projects]
  )

  return (
    <section className="space-y-6">
      <div className="rounded border p-4">
        <p className="text-sm text-gray-500">Organization</p>
        <p className="text-xl font-medium">{data.org.name}</p>
        <p className="text-sm">Plan: {data.org.plan}</p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="rounded border p-4">
          <p className="text-sm text-gray-500">Active users</p>
          <p className="text-2xl font-semibold">{data.metrics.activeUsers}</p>
        </div>
        <div className="rounded border p-4">
          <p className="text-sm text-gray-500">MRR</p>
          <p className="text-2xl font-semibold">${(data.metrics.mrrCents / 100).toLocaleString()}</p>
        </div>
      </div>

      <div className="rounded border p-4">
        <p className="mb-3 text-sm text-gray-500">Active projects ({activeProjects.length})</p>
        <ul className="space-y-2">
          {activeProjects.map((project) => (
            <li key={project.id} className="flex items-center justify-between">
              <span>{project.name}</span>
              <span className="text-xs text-gray-500">{new Date(project.updated_at).toLocaleString()}</span>
            </li>
          ))}
        </ul>
      </div>

      <ActivityFeed orgId={data.org.id} />
    </section>
  )
}

export const DashboardClient = memo(DashboardClientImpl)
