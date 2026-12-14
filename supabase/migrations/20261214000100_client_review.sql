begin;

alter table public.vehicles
  add column if not exists body_type text,
  add column if not exists drivetrain text,
  add column if not exists service_history text,
  add column if not exists demo_stock boolean not null default false;

alter table public.staff add column if not exists must_change_password boolean not null default false;

update public.vehicles
set demo_stock = true, status = case when status = 'available' then 'hidden' else status end
where lower(vin) in ('demomotorhouse001','demomotorhouse002','demomotorhouse003');

create or replace function public.current_staff()
returns public.staff language sql stable security definer set search_path = public as $$
  select * from public.staff
  where auth_user_id = auth.uid() and active and not must_change_password
  limit 1;
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select public.current_staff_id() is not null;
$$;

drop policy if exists staff_self_read on public.staff;
create policy staff_self_read on public.staff for select to authenticated
  using (auth_user_id = auth.uid() and active);

drop policy if exists suppliers_staff on public.suppliers;
create policy suppliers_staff on public.suppliers for select to authenticated
  using (public.has_role(array['owner','manager','accountant']));

drop policy if exists customers_read on public.customers;
create policy customers_read on public.customers for select to authenticated
  using (public.has_role(array['owner','manager','accountant'])
    or (public.has_role(array['sales']) and assigned_to = public.current_staff_id()));
drop policy if exists customers_write on public.customers;

drop policy if exists leads_staff_read on public.leads;
create policy leads_staff_read on public.leads for select to authenticated
  using (public.has_role(array['owner','manager'])
    or (public.has_role(array['sales']) and assigned_to = public.current_staff_id()
        and kind not in ('valuation','consignment')));
drop policy if exists leads_staff_write on public.leads;
drop policy if exists leads_staff_delete on public.leads;
drop policy if exists leads_public_insert on public.leads;

drop policy if exists payments_staff on public.payments;
create policy payments_staff on public.payments for select to authenticated using (
  public.has_role(array['owner','manager','accountant']) or
  (public.has_role(array['sales']) and exists (
    select 1 from public.deals d where d.id = deal_id and d.salesperson_id = public.current_staff_id()
  ))
);
drop policy if exists instalments_staff on public.instalments;
create policy instalments_staff on public.instalments for select to authenticated using (
  public.has_role(array['owner','manager','accountant']) or
  (public.has_role(array['sales']) and exists (
    select 1 from public.deals d where d.id = deal_id and d.salesperson_id = public.current_staff_id()
  ))
);
drop policy if exists interactions_staff on public.interactions;
create policy interactions_staff on public.interactions for select to authenticated using (
  public.has_role(array['owner','manager']) or
  (public.has_role(array['sales']) and staff_id = public.current_staff_id())
);
drop policy if exists deals_write on public.deals;
drop policy if exists vehicles_staff_write on public.vehicles;
drop policy if exists notifications_staff on public.notifications;
create policy notifications_staff on public.notifications for select to authenticated
  using (public.has_role(array['owner','manager','accountant']));
drop policy if exists staff_manager_write on public.staff;

revoke insert, update, delete on public.vehicles, public.leads, public.customers,
  public.deals, public.interactions, public.payments, public.instalments,
  public.suppliers, public.orders, public.expenses, public.notifications, public.staff from anon, authenticated;

drop policy if exists vehicles_public_read on public.vehicles;
create policy vehicles_public_read on public.vehicles for select to anon, authenticated using (
  (not demo_stock and status in ('available','reserved'))
  or public.has_role(array['owner','manager','accountant'])
);

revoke select on public.vehicles from anon, authenticated;
grant select (id, make, model, year, mileage, trim, transmission, fuel, colour,
  condition, status, price, description, financing, photos, body_type, drivetrain, service_history)
  on public.vehicles to anon, authenticated;
grant select on public.vehicles to service_role;

drop policy if exists vehicle_photos_staff_insert on storage.objects;
create policy vehicle_photos_staff_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'vehicle-photos' and (
    ((storage.foldername(name))[1] = 'showroom' and public.has_role(array['owner','manager']))
    or ((storage.foldername(name))[1] = 'brand' and public.has_role(array['owner']))
  )
);
drop policy if exists vehicle_photos_staff_update on storage.objects;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('seller-submissions', 'seller-submissions', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
drop policy if exists seller_photos_review on storage.objects;
create policy seller_photos_review on storage.objects for select to authenticated
  using (bucket_id = 'seller-submissions' and public.has_role(array['owner','manager']));

create or replace function public.sync_buyer_lead_customer()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  normalized_email text := nullif(lower(trim(new.email)), '');
  normalized_phone text := nullif(regexp_replace(coalesce(new.phone, ''), '\D', '', 'g'), '');
  customer public.customers;
begin
  if new.kind in ('valuation','consignment') then return new; end if;
  if new.customer_id is not null then
    select * into customer from public.customers where id = new.customer_id for update;
  elsif normalized_email is not null or normalized_phone is not null then
    perform pg_advisory_xact_lock(hashtextextended('buyer:' || coalesce(normalized_email, normalized_phone), 0));
    select c.* into customer
    from public.customers c
    where (normalized_email is not null and lower(trim(c.email)) = normalized_email)
       or (normalized_phone is not null and regexp_replace(coalesce(c.phone, ''), '\D', '', 'g') = normalized_phone)
    order by (normalized_email is not null and lower(trim(c.email)) = normalized_email) desc nulls last, c.id
    limit 1 for update;
  end if;

  if customer.id is null then
    insert into public.customers(name,email,phone,assigned_to)
    values (new.name, normalized_email, new.phone, new.assigned_to)
    returning * into customer;
  elsif new.assigned_to is not null and customer.assigned_to is null then
    update public.customers set assigned_to = new.assigned_to where id = customer.id;
  elsif new.assigned_to is not null and customer.assigned_to <> new.assigned_to then
    raise exception 'This customer is assigned to another salesperson. Reassign the customer first.';
  end if;
  new.customer_id := customer.id;
  return new;
end;
$$;

revoke execute on function public.sync_buyer_lead_customer() from public, anon, authenticated;
drop trigger if exists link_buyer_customer on public.leads;
create trigger link_buyer_customer before insert or update of customer_id,assigned_to,kind
  on public.leads for each row execute function public.sync_buyer_lead_customer();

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
    and not must_change_password and role in ('owner','manager')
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
revoke execute on function public.finalize_seller_review(bigint,bigint,text,jsonb) from public, anon, authenticated;
grant execute on function public.finalize_seller_review(bigint,bigint,text,jsonb) to service_role;
revoke execute on function public.review_seller_request(bigint,text,jsonb) from public, anon, authenticated;

commit;
