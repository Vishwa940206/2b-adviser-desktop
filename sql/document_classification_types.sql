-- Run this once in the Supabase SQL editor.
-- Expands the check constraint on application_documents.ai_classified_type to
-- include the finer-grained UK mortgage document types used by the AI document
-- classifier (SA302, Tax Year Overview, Credit File, Contract, Selfie) — the
-- constraint previously only allowed the original, coarser set. Without this,
-- every upload the AI classifies as one of the new types fails to save (caught
-- silently by the API route's error handling, so the upload UI just shows the
-- file as failed with no obvious reason why).

alter table application_documents
  drop constraint application_documents_ai_classified_type_check;

alter table application_documents
  add constraint application_documents_ai_classified_type_check
  check (ai_classified_type in (
    'id',
    'proof_of_address',
    'payslip',
    'bank_statement',
    'sa302',
    'tax_year_overview',
    'credit_file',
    'contract',
    'selfie',
    'policy',
    'other',
    'unknown'
  ));
