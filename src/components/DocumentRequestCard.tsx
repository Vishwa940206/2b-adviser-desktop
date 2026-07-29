"use client";

import { ExternalLink, Mail } from "lucide-react";

import { getRequiredDocLabels } from "@/data/requiredDocuments";
import type { B2BApplication } from "@/types/database";

function formatEmployment(e: string | null): string {
  switch ((e ?? "").toLowerCase()) {
    case "employed": return "Employed";
    case "self_employed": return "Self-Employed";
    case "contractor": return "Contractor";
    case "retired": return "Retired";
    default: return "Employed";
  }
}

interface DocumentRequestCardProps {
  app: B2BApplication;
  adviserEmail: string | null;
  adviserName: string | null;
  docCount?: number;
  sent: boolean;
  onSend: () => void;
  /** Use in narrow containers (e.g. a sidebar) — stacks the header/footer instead of the wide-list horizontal layout. */
  compact?: boolean;
}

export function DocumentRequestCard({ app, adviserEmail, adviserName, docCount = 0, sent, onSend, compact = false }: DocumentRequestCardProps) {
  const docs = getRequiredDocLabels(app.employment);

  const handleSend = () => {
    const docList = docs.map((d, i) => `${i + 1}. ${d}`).join("\n");
    const uploadLink = `${window.location.origin}/upload/${app.id}`;
    const subject = `Documents required — your mortgage application`;
    const body = [
      `Dear ${app.applicant_full_name},`,
      "",
      "Thank you for submitting your mortgage enquiry. To progress your application, please provide the following documents:",
      "",
      docList,
      "",
      "You can upload your documents securely using the link below — no account needed:",
      uploadLink,
      "",
      `Alternatively, you can email scans directly to ${adviserEmail ?? "your adviser"}.`,
      "",
      "If you have any questions, please don't hesitate to get in touch.",
      "",
      "Kind regards,",
      adviserName ?? "Your Adviser",
    ].join("\n");

    const mailto =
      `mailto:${encodeURIComponent(app.applicant_email ?? "")}` +
      `?subject=${encodeURIComponent(subject)}` +
      `&body=${encodeURIComponent(body)}`;

    window.location.href = mailto;
    onSend();
  };

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-white shadow-sm overflow-hidden">
      {/* Client header */}
      <div className={`px-5 py-4 border-b border-[var(--border)] ${compact ? "space-y-3" : "flex items-center justify-between"}`}>
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-full bg-[var(--primary-light)] flex items-center justify-center text-[var(--primary)] font-extrabold text-sm shrink-0">
            {app.applicant_full_name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="font-bold text-sm text-[var(--text-primary)] truncate">
              {app.applicant_full_name}
            </div>
            <div className="text-xs text-[var(--text-secondary)] truncate">
              {app.applicant_email ?? app.applicant_phone ?? "No contact info"}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-[var(--text-muted)] bg-[var(--bg)] border border-[var(--border)] px-2.5 py-1 rounded-full font-medium whitespace-nowrap">
            {formatEmployment(app.employment)}
          </span>
          {docCount > 0 && (
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-100 text-blue-700 whitespace-nowrap">
              {docCount} uploaded
            </span>
          )}
          <span
            className={`text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap ${
              sent ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"
            }`}
          >
            {sent ? "✓ Sent" : "Not sent"}
          </span>
        </div>
      </div>

      {/* Document checklist */}
      <div className="px-5 py-4">
        <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)] mb-3">
          Documents required
        </p>
        <div className={`grid gap-x-8 gap-y-2 ${compact ? "grid-cols-1" : "grid-cols-2"}`}>
          {docs.map((doc, i) => (
            <div key={i} className="flex items-start gap-2 text-sm text-[var(--text-secondary)]">
              <span className="text-[var(--primary)] shrink-0 mt-0.5 font-bold text-xs">
                {i + 1}.
              </span>
              {doc}
            </div>
          ))}
        </div>
      </div>

      {/* Action footer */}
      <div className={`px-5 py-3.5 border-t border-[var(--border)] bg-[var(--bg)] ${compact ? "space-y-3" : "flex items-center justify-between gap-4"}`}>
        <p className="text-xs text-[var(--text-muted)] truncate">
          {app.applicant_email
            ? `Sends to: ${app.applicant_email}`
            : "No email — update the application to add one"}
        </p>
        <div className={`flex items-center gap-2 ${compact ? "" : "shrink-0"}`}>
          {docCount > 0 && (
            <a
              href={`/upload/${app.id}`}
              target="_blank"
              rel="noreferrer"
              className={`flex items-center justify-center gap-1.5 rounded-full border border-[var(--border)] bg-white text-[var(--text-secondary)] px-3.5 py-2 text-sm font-semibold hover:border-[var(--primary)] hover:text-[var(--primary)] transition ${compact ? "flex-1" : ""}`}
            >
              <ExternalLink size={13} />
              View Uploads
            </a>
          )}
          <button
            onClick={handleSend}
            disabled={!app.applicant_email}
            className={`flex items-center justify-center gap-2 rounded-full bg-[var(--primary)] text-white px-4 py-2 text-sm font-semibold hover:bg-[var(--primary-dark)] disabled:opacity-40 transition ${compact ? "flex-1" : ""}`}
          >
            <Mail size={14} />
            {sent ? "Re-send Request" : "Send Document Request"}
          </button>
        </div>
      </div>
    </div>
  );
}
