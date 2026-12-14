begin;

create table public.temporary_password_deferrals (
  session_id uuid primary key references auth.sessions(id) on delete cascade
);
alter table public.temporary_password_deferrals enable row level security;
revoke all on public.temporary_password_deferrals from public, anon, authenticated;

create function public.temporary_password_deferred()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.temporary_password_deferrals d
    join auth.sessions s on s.id = d.session_id
    where s.id = (auth.jwt()->>'session_id')::uuid and s.user_id = auth.uid()
  );
$$;

create function public.defer_temporary_password()
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.temporary_password_deferrals (session_id)
  select s.id from auth.sessions s
  join public.staff p on p.auth_user_id = s.user_id
  where s.id = (auth.jwt()->>'session_id')::uuid and s.user_id = auth.uid()
    and p.active and p.must_change_password
  on conflict (session_id) do nothing;

  if not public.temporary_password_deferred() then
    raise exception 'This sign-in cannot defer the password reminder' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function public.temporary_password_deferred(), public.defer_temporary_password() from public, anon;
grant execute on function public.temporary_password_deferred(), public.defer_temporary_password() to authenticated;

create or replace function public.current_staff()
returns public.staff language sql stable security definer set search_path = '' as $$
  select * from public.staff
  where auth_user_id = auth.uid() and active
    and (not must_change_password or public.temporary_password_deferred())
  limit 1;
$$;

-- The Edge Function authorizes the staff session before calling this service-only function.
create or replace function public.finalize_seller_review(
  p_staff_id bigint, p_lead_id bigint, p_decision text, p_vehicle jsonb
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  lead public.leads;
  listing public.vehicles;
  new_vehicle_id bigint;
begin
  if not exists (
    select 1 from public.staff where id = p_staff_id and active
    and role in ('owner','manager')
  ) then raise exception 'Only Owner or Manager can review submissions'; end if;

  select * into lead from public.leads where id = p_lead_id for update;
  if lead.id is null or lead.kind not in ('valuation','consignment') then
    raise exception 'Seller request not found' using errcode = 'P0002';
  end if;
  if lead.vehicle_id is not null or lead.status in ('approved','closed','declined') then
    raise exception 'This request has already been resolved' using errcode = '23505';
  end if;
  if p_decision = 'decline' then
    update public.leads set status = 'declined' where id = p_lead_id;
    insert into public.audit(staff_id,action,entity,record_id) values(p_staff_id,'decline seller request','leads',p_lead_id);
    return jsonb_build_object('id', p_lead_id);
  end if;
  if p_decision <> 'publish' or p_vehicle is null then raise exception 'Invalid review decision'; end if;
  listing := jsonb_populate_record(null::public.vehicles, p_vehicle);
  insert into public.vehicles(vin,make,model,year,mileage,transmission,fuel,colour,trim,
      condition,status,price,purchase_price,description,financing,photos,body_type,drivetrain,service_history)
  values(listing.vin,listing.make,listing.model,listing.year,listing.mileage,listing.transmission,
      listing.fuel,listing.colour,listing.trim,listing.condition,'available',listing.price,listing.purchase_price,
      listing.description,listing.financing,listing.photos,listing.body_type,listing.drivetrain,listing.service_history)
  returning id into new_vehicle_id;
  update public.leads set status = 'approved', vehicle_id = new_vehicle_id where id = p_lead_id;
  insert into public.audit(staff_id,action,entity,record_id,details) values
    (p_staff_id,'approve seller request','leads',p_lead_id,'Vehicle #' || new_vehicle_id),
    (p_staff_id,'publish seller listing','vehicles',new_vehicle_id,'available');
  return jsonb_build_object('id', p_lead_id, 'vehicleId', new_vehicle_id);
end;
$$;
commit;
