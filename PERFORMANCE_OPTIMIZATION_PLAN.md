# Next.js + Supabase Performance Optimization Plan (Target: <1s Navigation)

## Current blocker
The repository currently contains no application source files (only `.gitkeep`), so a code-level audit and direct patching of routes/components is not possible yet.

This document provides a production-grade optimization blueprint you can apply immediately once your app files are present.

---

## Priority 0 (Highest Impact): Remove client-side waterfall fetching

### Anti-pattern (before)
```tsx
'use client'

import { useEffect, useState } from 'react'

export default function Dashboard() {
  const [profile, setProfile] = useState<any>(null)
  const [projects, setProjects] = useState<any[]>([])

  useEffect(() => {
    fetch('/api/profile')
      .then((r) => r.json())
      .then((p) => {
        setProfile(p)
        return fetch(`/api/projects?org=${p.org_id}`)
      })
      .then((r) => r.json())
      .then(setProjects)
  }, [])

  return <div>{projects.length}</div>
}
```

### Optimized (after)
```tsx
// app/dashboard/page.tsx (Server Component)
import { Suspense } from 'react'
import { getDashboardData } from '@/lib/data/dashboard'
import DashboardClient from './DashboardClient'

export default async function DashboardPage() {
  const dataPromise = getDashboardData() // one server-side request path

  return (
    <Suspense fallback={<div className="skeleton">Loading dashboard...</div>}>
      {/* pass resolved data once */}
      <DashboardClient data={await dataPromise} />
    </Suspense>
  )
}
```

```ts
// lib/data/dashboard.ts
import { cache } from 'react'
import { createServerClient } from '@/lib/supabase/server'

export const getDashboardData = cache(async () => {
  const supabase = await createServerClient()

  // Parallelize related requests; select minimal columns only
  const [profileRes, projectsRes] = await Promise.all([
    supabase.from('profiles').select('id, org_id, plan_tier').single(),
    supabase
      .from('projects')
      .select('id, name, updated_at, status')
      .order('updated_at', { ascending: false })
      .limit(20),
  ])

  if (profileRes.error) throw profileRes.error
  if (projectsRes.error) throw projectsRes.error

  return {
    profile: profileRes.data,
    projects: projectsRes.data,
  }
})
```

Impact: removes client waterfalls and duplicated network round-trips during route transitions.

---

## Priority 1: Apply explicit caching strategy by data volatility

### 1) Static-ish data (plans, product config, countries, templates)
```ts
await fetch(url, { cache: 'force-cache' })
```

### 2) Semi-dynamic dashboards/lists
```ts
await fetch(url, {
  next: { revalidate: 30, tags: ['dashboard', `org:${orgId}`] },
})
```

### 3) Highly user-specific/live data
```ts
await fetch(url, { cache: 'no-store' })
```

### Invalidate on mutation
```ts
import { revalidateTag } from 'next/cache'

export async function POST(req: Request) {
  // ... write data
  revalidateTag('dashboard')
  return Response.json({ ok: true })
}
```

Rule: default to `revalidate` + tags for SaaS dashboards; use `no-store` only when absolutely necessary.

---

## Priority 2: Deduplicate and cache repeated Supabase queries

### Anti-pattern
- Same `supabase.from('orgs')...` query called in layout, navbar, page, and widget independently.

### Fix
- Create server data access module per domain and wrap with React `cache(...)`.
- Fetch once in parent layout/page and pass to children.

```ts
import { cache } from 'react'

export const getOrgContext = cache(async (orgId: string) => {
  const supabase = await createServerClient()
  const { data, error } = await supabase
    .from('organizations')
    .select('id, name, plan, logo_url')
    .eq('id', orgId)
    .single()

  if (error) throw error
  return data
})
```

---

## Priority 3: Fix over-fetching and pagination

### Before
```ts
supabase.from('events').select('*').eq('org_id', orgId)
```

### After
```ts
supabase
  .from('events')
  .select('id, type, actor_name, created_at')
  .eq('org_id', orgId)
  .order('created_at', { ascending: false })
  .range(0, 49)
```

### DB indexes for common filters
```sql
create index concurrently if not exists idx_events_org_created_at
on events (org_id, created_at desc);

create index concurrently if not exists idx_projects_org_status_updated
on projects (org_id, status, updated_at desc);
```

Also run `EXPLAIN ANALYZE` for your slowest 10 queries and only then add indexes.

---

## Priority 4: Reduce client bundle + rerenders

- Move interactive-only code behind `use client`; keep everything else server-rendered.
- Avoid global client providers in `app/layout.tsx` unless required.
- Split heavy charts/editors with dynamic import.

```tsx
import dynamic from 'next/dynamic'

const HeavyChart = dynamic(() => import('./HeavyChart'), {
  ssr: false,
  loading: () => <div>Loading chart...</div>,
})
```

- Memoize expensive derived data in client components:
```tsx
const grouped = useMemo(() => groupRows(rows), [rows])
```

- Stabilize callbacks for deeply nested children:
```tsx
const onSelect = useCallback((id: string) => setSelected(id), [])
```

---

## Priority 5: Client cache for interactive views (SWR)

Use SWR when the user stays on the page and performs frequent local interactions.

```tsx
'use client'
import useSWR from 'swr'

const fetcher = (url: string) => fetch(url).then((r) => r.json())

export function ActivityFeed({ orgId }: { orgId: string }) {
  const { data, isLoading, mutate } = useSWR(
    `/api/activity?orgId=${orgId}`,
    fetcher,
    {
      dedupingInterval: 10_000,
      revalidateOnFocus: false,
      keepPreviousData: true,
    }
  )

  if (isLoading) return <div>Loading...</div>
  return <FeedList rows={data.rows} onRefresh={() => mutate()} />
}
```

---

## Priority 6: Loading UX and route-transition smoothness

- Add `loading.tsx` per route segment.
- Use Suspense boundaries around the slowest widgets, not the whole page.
- Preload likely next routes with `<Link prefetch />` (default in viewport).
- Keep nav shell persistent in parent layout to avoid full remount.

---

## Priority 7: Images/assets

- Use `next/image` with explicit `sizes`.
- Convert large PNG/JPG to AVIF/WebP.
- Lazy-load below-the-fold media.
- Self-host fonts with `next/font` and avoid large icon libraries.

---

## Runtime/architecture guidance

### Server Components (default)
Use for:
- Supabase reads
- Auth/session-derived rendering
- SEO pages
- expensive data joins/aggregation

### Client Components
Use only for:
- Local state + event handlers
- drag/drop, forms, editors, realtime widgets

### Edge vs Node runtime
- Use **Node runtime** for most Supabase-backed dashboards and heavier dependencies.
- Use **Edge runtime** only for lightweight latency-critical checks and simple middleware logic.

### CDN
- Cache static assets aggressively.
- Consider caching public API GETs at edge with short TTL + stale-while-revalidate.

---

## Measurement and verification plan (required)

1. Add server timing logs around key loaders.
2. Capture baseline and post-change metrics:
   - TTFB
   - route transition duration
   - JS transferred
   - slow query p95
3. Use Next bundle analyzer and remove largest client chunks first.
4. Set SLO targets:
   - p50 navigation < 700ms
   - p95 navigation < 1.2s

---

## What to provide for a true code-level audit

To produce the detailed bottleneck report with concrete file-by-file fixes, share:
- `app/` and/or `pages/` routes
- Supabase client/server setup files
- APIs or route handlers
- 2–3 representative slow pages
- optional DB query logs / `EXPLAIN ANALYZE`

With those files, I can return a ranked bottleneck matrix and direct patches to reach sub-1s navigation.
