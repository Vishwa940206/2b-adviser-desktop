"use client";

import { formatDistanceToNowStrict } from "date-fns";
import { MessageCircle } from "lucide-react";
import { useMemo, useState } from "react";

import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { Spinner } from "@/components/Spinner";
import { useWhatsAppLeads } from "@/hooks/useWhatsAppLeads";

export default function WhatsAppPage() {
  const { data, loading, error, refresh } = useWhatsAppLeads();
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data;
    return data.filter(
      (l) =>
        (l.display_name ?? "").toLowerCase().includes(q) ||
        l.phone_number.toLowerCase().includes(q)
    );
  }, [data, search]);

  return (
    <>
      <PageHeader
        title="WhatsApp"
        subtitle={`${data.length} ${data.length === 1 ? "lead" : "leads"} from your WhatsApp Business number`}
        actions={
          <>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or number…"
              className="w-64 rounded-lg border border-[var(--border)] bg-white px-3.5 py-2 text-sm focus:border-[var(--primary)] outline-none"
            />
            <button
              onClick={refresh}
              className="rounded-lg border border-[var(--border)] bg-white px-4 py-2 text-sm font-semibold hover:bg-[var(--primary-light)]"
            >
              Refresh
            </button>
          </>
        }
      />
      <div className="p-8">
        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 mb-4">
            Failed to load: {error}
          </div>
        ) : null}
        {loading ? (
          <Spinner />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon="💬"
            title={search ? "No matches" : "No WhatsApp leads yet"}
            description={
              search
                ? "Try a different name or number."
                : "Once your WhatsApp Business number is connected via the Cloud API webhook, incoming conversations will appear here automatically."
            }
          />
        ) : (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-[var(--primary-light)] text-[var(--text-secondary)] text-xs uppercase tracking-wide">
                <tr>
                  <th className="text-left px-4 py-3">Contact</th>
                  <th className="text-left px-4 py-3">Last message</th>
                  <th className="text-right px-4 py-3">Messages</th>
                  <th className="text-right px-4 py-3">Last active</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((l) => (
                  <tr key={l.id} className="border-t border-[var(--border)] hover:bg-[var(--primary-light)] transition">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
                          <MessageCircle size={14} className="text-emerald-600" />
                        </div>
                        <div>
                          <div className="font-semibold text-[var(--text-primary)]">
                            {l.display_name ?? l.phone_number}
                          </div>
                          {l.display_name && (
                            <div className="text-xs text-[var(--text-muted)]">{l.phone_number}</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)] max-w-xs truncate">
                      {l.last_message || "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-[var(--text-primary)]">
                      {l.message_count}
                    </td>
                    <td className="px-4 py-3 text-right text-[var(--text-secondary)] text-xs">
                      {formatDistanceToNowStrict(new Date(l.last_message_at), { addSuffix: true })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
