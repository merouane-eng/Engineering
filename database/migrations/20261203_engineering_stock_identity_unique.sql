-- Enforce one-to-one Engineering ↔ Stock Pro identity links.
-- The application also checks for duplicates to return a friendly conflict response;
-- this partial unique index closes the race between concurrent administrator updates.
create unique index if not exists engineering_stock_access_stock_auth_user_uidx
  on public.engineering_stock_access (stock_auth_user_id)
  where enabled = true and stock_auth_user_id is not null;
