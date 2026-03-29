create index concurrently if not exists idx_projects_org_updated_at
on projects (org_id, updated_at desc);

create index concurrently if not exists idx_events_org_created_at
on events (org_id, created_at desc);

create index concurrently if not exists idx_org_metrics_org_id
on org_metrics (org_id);
