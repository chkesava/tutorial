'use client'

import useSWR from 'swr'

type ActivityResponse = {
  rows: Array<{
    id: string
    type: string
    actor_name: string
    created_at: string
  }>
}

const fetcher = async (url: string) => {
  const res = await fetch(url)
  if (!res.ok) {
    throw new Error('Unable to load activity feed')
  }
  return (await res.json()) as ActivityResponse
}

export function ActivityFeed({ orgId }: { orgId: string }) {
  const { data, isLoading, error } = useSWR(`/api/activity?orgId=${orgId}`, fetcher, {
    dedupingInterval: 15_000,
    revalidateOnFocus: false,
    keepPreviousData: true,
  })

  if (isLoading) return <div className="rounded border p-4">Loading activity...</div>
  if (error) return <div className="rounded border p-4">Failed to load activity.</div>

  return (
    <div className="rounded border p-4">
      <p className="mb-3 text-sm text-gray-500">Recent activity</p>
      <ul className="space-y-2">
        {data?.rows.map((row) => (
          <li key={row.id} className="flex items-center justify-between text-sm">
            <span>
              <strong>{row.actor_name}</strong> {row.type}
            </span>
            <span className="text-xs text-gray-500">{new Date(row.created_at).toLocaleTimeString()}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
