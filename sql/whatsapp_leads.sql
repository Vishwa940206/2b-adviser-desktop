-- WhatsApp leads: run this once in the Supabase SQL editor.
-- Stores one row per unique WhatsApp contact who has messaged the
-- connected Business number, with a running message count and a
-- preview of the latest message (no full thread history — see
-- WHATSAPP_SETUP notes for scope).

create table whatsapp_leads (
  id uuid primary key default gen_random_uuid(),
  phone_number text not null unique,
  display_name text,
  last_message text,
  message_count int not null default 1,
  first_seen_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);

create index whatsapp_leads_last_message_at_idx on whatsapp_leads (last_message_at desc);

alter table whatsapp_leads enable row level security;

create policy "Authenticated advisers can view WhatsApp leads"
  on whatsapp_leads for select
  to authenticated
  using (true);

-- Inserts/updates happen via the webhook route using the service role key,
-- which bypasses RLS, so no insert/update policy is needed here.
