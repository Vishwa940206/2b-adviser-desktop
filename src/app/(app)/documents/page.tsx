"use client";

import { useEffect, useMemo, useState } from "react";

import { DocumentRequestCard } from "@/components/DocumentRequestCard";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { Spinner } from "@/components/Spinner";
import { supabase } from "@/lib/supabase";
import { markDocumentRequestSent, useApplications } from "@/hooks/useApplications";
import { useUser } from "@/hooks/useUser";
import type { AppDocClassifiedType } from "@/types/database";

export default function DocumentsPage() {
  const { data: applications, loading, error, refresh } = useApplications("all");
  const { email: adviserEmail, fullName: adviserName, id: adviserId } = useUser();
  const [search, setSearch] = useState("");
  const [docCounts, setDocCounts] = useState<Record<string, number>>({});
  const [docTypes, setDocTypes] = useState<Record<string, (AppDocClassifiedType | null)[]>>({});

  // Fetch document counts + classified types per application in one query
  useEffect(() => {
    if (!applications.length || !adviserId) return;
    const ids = applications.map((a) => a.id);
    supabase
      .from("application_documents")
      .select("application_id, ai_classified_type")
      .in("application_id", ids)
      .then(({ data }) => {
        if (!data) return;
        const counts: Record<string, number> = {};
        const types: Record<string, (AppDocClassifiedType | null)[]> = {};
        data.forEach((d) => {
          counts[d.application_id] = (counts[d.application_id] ?? 0) + 1;
          (types[d.application_id] ??= []).push(d.ai_classified_type);
        });
        setDocCounts(counts);
        setDocTypes(types);
      });
  }, [applications, adviserId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return applications;
    return applications.filter(
      (a) =>
        a.applicant_full_name.toLowerCase().includes(q) ||
        (a.applicant_email ?? "").toLowerCase().includes(q)
    );
  }, [applications, search]);

  const sentCount = useMemo(
    () => applications.filter((a) => a.document_request_sent_at != null).length,
    [applications]
  );
  const pendingCount = applications.length - sentCount;

  return (
    <>
      <PageHeader
        title="Documents"
        subtitle="Send document checklists to clients by email"
      />

      <div className="p-6 space-y-6 max-w-4xl">
        {/* Stats */}
        <div className="grid grid-cols-3 gap-4">
          <StatCard label="Total Applications" value={applications.length} color="purple" />
          <StatCard label="Requests Sent" value={sentCount} color="green" />
          <StatCard label="Awaiting Request" value={pendingCount} color="amber" />
        </div>

        {/* Search */}
        <div className="flex items-center gap-3">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or email…"
            className="w-72 rounded-lg border border-[var(--border)] bg-white px-3.5 py-2 text-sm focus:border-[var(--primary)] outline-none"
          />
          {!loading && (
            <span className="text-sm text-[var(--text-secondary)]">
              {filtered.length} {filtered.length === 1 ? "client" : "clients"}
            </span>
          )}
        </div>

        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {error}
          </div>
        ) : loading ? (
          <Spinner />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon="📄"
            title={search ? "No matches" : "No applications yet"}
            description={
              search
                ? "Try a different name or email."
                : "Document requests appear here once clients submit your application form."
            }
          />
        ) : (
          <div className="space-y-4">
            {filtered.map((app) => (
              <DocumentRequestCard
                key={app.id}
                app={app}
                adviserEmail={adviserEmail}
                adviserName={adviserName}
                docCount={docCounts[app.id] ?? 0}
                receivedTypes={docTypes[app.id] ?? []}
                sent={app.document_request_sent_at != null}
                onSend={() => markDocumentRequestSent(app.id).then(refresh)}
              />
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function StatCard({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: "purple" | "green" | "amber";
}) {
  const cls =
    color === "green"
      ? "text-green-600"
      : color === "amber"
      ? "text-amber-600"
      : "text-[var(--primary)]";
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-white p-5 shadow-sm">
      <div className={`text-3xl font-extrabold ${cls}`}>{value}</div>
      <div className="text-xs text-[var(--text-secondary)] font-medium mt-1">{label}</div>
    </div>
  );
}
