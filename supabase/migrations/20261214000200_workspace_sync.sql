begin;

create table public.dealership_revisions (
  scope text primary key check (scope in ('catalogue', 'staff')),
  revision uuid not null default gen_random_uuid()
);

insert into public.dealership_revisions (scope) values ('catalogue'), ('staff');
alter table public.dealership_revisions enable row level security;
revoke all on public.dealership_revisions from public, anon, authenticated;
grant select on public.dealership_revisions to anon, authenticated;
create policy read_dealership_revision on public.dealership_revisions
  for select to anon, authenticated
  using (scope = 'catalogue' or (scope = 'staff' and public.is_staff()));

-- Publish only an opaque invalidation token. Each client fetches its existing
-- role-scoped view separately, even when a row disappears from its permissions.
create function public.advance_dealership_revision()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  previous_row jsonb;
  next_row jsonb;
  was_listed boolean;
  is_listed boolean;
  update_catalogue boolean := false;
begin
  update public.dealership_revisions set revision = gen_random_uuid() where scope = 'staff';

  if TG_LEVEL = 'ROW' then
    if TG_OP <> 'INSERT' then previous_row := to_jsonb(OLD); end if;
    if TG_OP <> 'DELETE' then next_row := to_jsonb(NEW); end if;

    if TG_TABLE_NAME = 'settings' then
      update_catalogue := ('brand' in (previous_row->>'key', next_row->>'key'))
        and previous_row is distinct from next_row;
    elsif TG_TABLE_NAME = 'vehicles' then
      was_listed := coalesce(not (previous_row->>'demo_stock')::boolean
        and previous_row->>'status' in ('available', 'reserved'), false);
      is_listed := coalesce(not (next_row->>'demo_stock')::boolean
        and next_row->>'status' in ('available', 'reserved'), false);
      update_catalogue := was_listed <> is_listed or (is_listed and exists (
        select 1 from unnest(array[
          'id', 'make', 'model', 'year', 'mileage', 'trim', 'transmission',
          'fuel', 'colour', 'condition', 'status', 'price', 'description',
          'financing', 'photos', 'body_type', 'drivetrain', 'service_history'
        ]) as fields(field)
        where previous_row->field is distinct from next_row->field
      ));
    end if;
  end if;

  if update_catalogue then
    update public.dealership_revisions set revision = gen_random_uuid() where scope = 'catalogue';
  end if;
  return null;
end;
$$;

revoke execute on function public.advance_dealership_revision() from public, anon, authenticated;

create trigger dealership_revision after insert or update or delete on public.vehicles
  for each row execute function public.advance_dealership_revision();
create trigger dealership_revision after insert or update or delete on public.settings
  for each row execute function public.advance_dealership_revision();

do $$
declare table_name text;
begin
  foreach table_name in array array[
    'staff', 'leads', 'customers', 'interactions', 'deals', 'payments',
    'instalments', 'suppliers', 'orders', 'expenses', 'notifications', 'audit'
  ] loop
    execute format('create trigger dealership_revision after insert or update or delete on public.%I
      for each statement execute function public.advance_dealership_revision()', table_name);
  end loop;
end;
$$;

alter publication supabase_realtime add table public.dealership_revisions;

commit;
