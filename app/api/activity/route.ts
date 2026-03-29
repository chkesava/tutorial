import { NextRequest } from 'next/server'
import { createServerClient } from '@/lib/supabase/server'

export const revalidate = 20

export async function GET(request: NextRequest) {
  const orgId = request.nextUrl.searchParams.get('orgId')
  if (!orgId) {
    return Response.json({ error: 'Missing orgId' }, { status: 400 })
  }

  const supabase = await createServerClient()
  const { data, error } = await supabase
    .from('events')
    .select('id, type, actor_name, created_at')
    .eq('org_id', orgId)
    .order('created_at', { ascending: false })
    .range(0, 29)

  if (error) {
    return Response.json({ error: error.message }, { status: 500 })
  }

  return Response.json(
    { rows: data },
    {
      headers: {
        'Cache-Control': 'public, s-maxage=20, stale-while-revalidate=60',
      },
    }
  )
}
