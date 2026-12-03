create table if not exists public.business_stores (
  business_id text primary key,
  slots jsonb not null default '[]'::jsonb,
  config jsonb not null default '{}'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  subscribers jsonb not null default '[]'::jsonb,
  booking_requests jsonb not null default '[]'::jsonb,
  registry jsonb,
  updated_at timestamptz not null default now()
);

alter table public.business_stores
  add column if not exists slots jsonb not null default '[]'::jsonb,
  add column if not exists config jsonb not null default '{}'::jsonb,
  add column if not exists metadata jsonb not null default '{}'::jsonb,
  add column if not exists subscribers jsonb not null default '[]'::jsonb,
  add column if not exists booking_requests jsonb not null default '[]'::jsonb,
  add column if not exists registry jsonb;

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'business_stores'
      and column_name = 'payload'
  ) then
    execute $migration$
      update public.business_stores
      set
        slots = coalesce(payload->'slots', slots, '[]'::jsonb),
        config = coalesce(payload->'config', config, '{}'::jsonb),
        metadata = coalesce(payload->'metadata', metadata, '{}'::jsonb),
        subscribers = coalesce(payload->'subscribers', subscribers, '[]'::jsonb),
        booking_requests = coalesce(payload->'bookingRequests', booking_requests, '[]'::jsonb),
        registry = coalesce(payload->'registry', registry)
    $migration$;
  end if;
end $$;

alter table public.business_stores
  drop column if exists payload;

create index if not exists business_stores_updated_at_idx
  on public.business_stores (updated_at desc);
