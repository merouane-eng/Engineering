-- The secret digest is supplied over the database connection and never committed.
create table stock_pro_private.gateway_config (
  singleton boolean primary key default true check (singleton),
  token_sha256 text not null check (token_sha256 ~ '^[a-f0-9]{64}$')
);
alter table stock_pro_private.gateway_config enable row level security;

create function stock_pro_private.request_actor()
returns uuid
language plpgsql stable security definer
set search_path = pg_catalog
as $request_actor$
declare
  headers jsonb := nullif(current_setting('request.headers', true), '')::jsonb;
  actor text := headers->>'x-engineering-stock-actor';
  presented text := headers->>'x-engineering-stock-token';
begin
  if actor is null or actor !~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
     or presented is null or presented !~ '^[a-f0-9]{64}$' then
    return null;
  end if;
  if not exists (
    select 1 from stock_pro_private.gateway_config
    where token_sha256 = encode(sha256(convert_to(presented, 'UTF8')), 'hex')
  ) then
    return null;
  end if;
  return (select id from public.effectif where id = actor::uuid and actif and role = 'admin');
end;
$request_actor$;
revoke execute on function stock_pro_private.request_actor() from public, anon, authenticated;
grant execute on function stock_pro_private.request_actor() to anon;

create function stock_pro.start_engineering_session()
returns void
language plpgsql security definer
set search_path = pg_catalog
as $start_session$
declare
  actor uuid := stock_pro_private.request_actor();
begin
  if actor is null then
    raise exception 'Accès Engineering refusé' using errcode = '42501';
  end if;
  insert into stock_pro_private.authors(id) values (actor) on conflict do nothing;
  insert into stock_pro.company_members(company_id, user_id, role, is_active)
    select id, actor, 'admin', true from stock_pro.companies
    on conflict (company_id, user_id) do nothing;
end;
$start_session$;
revoke execute on function stock_pro.start_engineering_session() from public, anon, authenticated;
grant execute on function stock_pro.start_engineering_session() to anon;

create function stock_pro.list_company_users_with_names(p_company_id uuid)
returns table(id uuid, company_id uuid, user_id uuid, role text, is_active boolean,
              full_name text, display_name text, email text)
language sql stable security definer
set search_path = pg_catalog
as $company_users$
  select m.id, m.company_id, m.user_id, m.role, m.is_active,
         concat_ws(' ', e.prenom, e.nom), concat_ws(' ', e.prenom, e.nom), e.username
  from stock_pro.company_members m
  join public.effectif e on e.id = m.user_id and e.actif and e.role = 'admin'
  where stock_pro_private.request_actor() is not null and m.company_id = p_company_id;
$company_users$;
revoke execute on function stock_pro.list_company_users_with_names(uuid) from public, anon, authenticated;
grant execute on function stock_pro.list_company_users_with_names(uuid) to anon;

create function stock_pro.list_spare_part_requesters(p_company_id uuid)
returns table(user_id uuid, full_name text, display_name text, email text, role text)
language sql stable security invoker
set search_path = pg_catalog
as $requesters$
  select user_id, full_name, display_name, email, role
  from stock_pro.list_company_users_with_names(p_company_id) where is_active;
$requesters$;
revoke execute on function stock_pro.list_spare_part_requesters(uuid) from public, anon, authenticated;
grant execute on function stock_pro.list_spare_part_requesters(uuid) to anon;

do $policies$
declare
  item record;
begin
  for item in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'stock_pro' and c.relkind = 'r'
      and c.relname not in ('user_invitations', 'push_subscriptions')
  loop
    execute format('grant select on stock_pro.%I to anon', item.relname);
    execute format(
      'create policy engineering_stock_read on stock_pro.%I for select to anon using ((select stock_pro_private.request_actor()) is not null)',
      item.relname
    );
  end loop;
end;
$policies$;
grant select on stock_pro.stock_balances to anon;
grant usage on schema stock_pro to anon;
