-- Run this once in the Supabase SQL editor, after sql/notifications.sql
-- and before sql/whatsapp_leads.sql go live. Adds the enum value the
-- WhatsApp webhook route needs when it calls notify() with type
-- "whatsapp_lead" — without it, that insert fails silently.

alter type notification_type add value 'whatsapp_lead';
