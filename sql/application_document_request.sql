-- Run this once in the Supabase SQL editor.
-- Tracks when a document request was sent for an application, so the
-- "Sent" / "Not sent" badge on the Documents page and the application
-- detail page reflects a real, persisted state instead of resetting on
-- every reload.

alter table b2b_applications
  add column document_request_sent_at timestamptz;
