import type { AppDocClassifiedType } from "@/types/database";

export interface RequiredDocItem {
  type: AppDocClassifiedType;
  label: string;
}

const EMPLOYED_DOCS: RequiredDocItem[] = [
  { type: "id", label: "Passport or Government-issued Photo ID" },
  { type: "proof_of_address", label: "Proof of Address (utility bill or bank letter, last 3 months)" },
  { type: "payslip", label: "Latest 3 Months Payslips" },
  { type: "bank_statement", label: "Last 3 Months Bank Statements (salary account)" },
  { type: "credit_file", label: "Credit File (Experian / Equifax / TransUnion)" },
];

const SELF_EMPLOYED_DOCS: RequiredDocItem[] = [
  { type: "id", label: "Passport or Government-issued Photo ID" },
  { type: "proof_of_address", label: "Proof of Address (utility bill or bank letter, last 3 months)" },
  { type: "bank_statement", label: "Last 3 Months Business Bank Statements" },
  { type: "sa302", label: "SA302 for Last 2 Years" },
  { type: "tax_year_overview", label: "Tax Year Overview (TYO) for Last 2 Years" },
  { type: "credit_file", label: "Credit File (Experian / Equifax / TransUnion)" },
];

const CONTRACTOR_DOCS: RequiredDocItem[] = [
  { type: "id", label: "Passport or Government-issued Photo ID" },
  { type: "proof_of_address", label: "Proof of Address (utility bill or bank letter, last 3 months)" },
  { type: "contract", label: "Current Contract (and previous if within 3 months of renewal)" },
  { type: "bank_statement", label: "Last 3 Months Bank Statements" },
  { type: "credit_file", label: "Credit File (Experian / Equifax / TransUnion)" },
];

export function getRequiredDocs(employment: string | null): RequiredDocItem[] {
  const e = (employment ?? "").toLowerCase();
  if (e === "self_employed" || e === "self-employed") return SELF_EMPLOYED_DOCS;
  if (e === "contractor") return CONTRACTOR_DOCS;
  return EMPLOYED_DOCS;
}

/** Legacy string checklist, kept for the adviser-side "send request" email body copy. */
export function getRequiredDocLabels(employment: string | null): string[] {
  return getRequiredDocs(employment).map((d) => d.label);
}

/** How many of the required document types (by employment) have at least one matching classified upload. */
export function countReceivedDocs(employment: string | null, classifiedTypes: (AppDocClassifiedType | null)[]): { received: number; total: number } {
  const required = getRequiredDocs(employment);
  const have = new Set(classifiedTypes.filter(Boolean));
  return { received: required.filter((d) => have.has(d.type)).length, total: required.length };
}

const TYPE_LABELS: Record<AppDocClassifiedType, string> = {
  id: "Passport / ID",
  proof_of_address: "Proof of Address",
  payslip: "Payslip",
  bank_statement: "Bank Statement",
  sa302: "SA302",
  tax_year_overview: "Tax Year Overview",
  credit_file: "Credit File",
  contract: "Contract",
  selfie: "Selfie",
  policy: "Policy Document",
  other: "Other Document",
  unknown: "Unclassified",
};

export function docTypeLabel(type: AppDocClassifiedType | null): string {
  if (!type) return "Pending";
  return TYPE_LABELS[type] ?? "Pending";
}
