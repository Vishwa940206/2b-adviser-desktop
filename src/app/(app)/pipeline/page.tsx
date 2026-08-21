"use client";

import { Briefcase, Calendar, Plus, Trash2, User, X } from "lucide-react";
import { useMemo, useState } from "react";

import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { Spinner } from "@/components/Spinner";
import { createCase, deleteCase, updateCase, updateCaseStage, useCases, type NewCaseInput } from "@/hooks/useCases";
import { useClients } from "@/hooks/useClients";
import { useUser } from "@/hooks/useUser";
import { formatCurrencyGBP, formatLongDate, humanizeEnum } from "@/lib/format";
import type { Case, CaseStage, CaseType } from "@/types/database";

const STAGES: { id: CaseStage; label: string }[] = [
  { id: "discovery", label: "Discovery" },
  { id: "documents", label: "Documents" },
  { id: "application", label: "Application" },
  { id: "review", label: "Review" },
  { id: "completed", label: "Completed" },
];

const CASE_TYPES: { value: CaseType; label: string }[] = [
  { value: "mortgage", label: "Mortgage" },
  { value: "insurance", label: "Insurance" },
  { value: "investment", label: "Investment" },
  { value: "pension", label: "Pension" },
];

const TYPE_PILL: Record<string, string> = {
  mortgage: "bg-blue-100 text-blue-700",
  insurance: "bg-violet-100 text-violet-700",
  investment: "bg-emerald-100 text-emerald-700",
  pension: "bg-amber-100 text-amber-700",
};

export default function PipelinePage() {
  const { id: adviserId } = useUser();
  const { data: cases, loading, error, refresh } = useCases();
  const { data: clients } = useClients();

  const [modalCase, setModalCase] = useState<Case | "new" | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<CaseStage | null>(null);

  const clientName = useMemo(() => {
    const map = new Map(clients.map((c) => [c.id, c.full_name]));
    return (clientId: string) => map.get(clientId) ?? "Unknown client";
  }, [clients]);

  const byStage = useMemo(() => {
    const grouped: Record<CaseStage, Case[]> = { discovery: [], documents: [], application: [], review: [], completed: [] };
    for (const c of cases) grouped[c.stage]?.push(c);
    return grouped;
  }, [cases]);

  const onDrop = async (stage: CaseStage) => {
    setDragOverStage(null);
    if (!dragId) return;
    const moved = cases.find((c) => c.id === dragId);
    setDragId(null);
    if (!moved || moved.stage === stage) return;
    try {
      await updateCaseStage(moved.id, stage);
      await refresh();
    } catch (e) {
      alert("Couldn't move case: " + (e instanceof Error ? e.message : "Unknown"));
    }
  };

  const onDelete = async (id: string) => {
    if (!confirm("Delete this case? This can't be undone.")) return;
    try {
      await deleteCase(id);
      await refresh();
    } catch (e) {
      alert("Couldn't delete: " + (e instanceof Error ? e.message : "Unknown"));
    }
  };

  return (
    <>
      <PageHeader
        title="Pipeline"
        subtitle="Your live mortgage and protection cases"
        actions={
          <button
            onClick={() => setModalCase("new")}
            disabled={clients.length === 0}
            className="flex items-center gap-2 rounded-lg bg-[var(--primary)] text-white px-4 py-2 text-sm font-semibold hover:bg-[var(--primary-dark)] disabled:opacity-50 transition"
            title={clients.length === 0 ? "Add a client first" : undefined}
          >
            <Plus size={14} /> New Case
          </button>
        }
      />

      <div className="p-6">
        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>
        ) : loading ? (
          <Spinner />
        ) : cases.length === 0 ? (
          <EmptyState
            icon="💼"
            title="No cases yet"
            description={
              clients.length === 0
                ? "Add a client first, then start tracking their case through your pipeline."
                : "Start tracking a client's case through discovery, documents, application, review, and completion."
            }
            action={
              clients.length > 0 ? (
                <button
                  onClick={() => setModalCase("new")}
                  className="rounded-lg bg-[var(--primary)] text-white px-4 py-2 text-sm font-semibold"
                >
                  + New Case
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="flex gap-4 overflow-x-auto pb-4">
            {STAGES.map((stage) => {
              const stageCases = byStage[stage.id];
              const stageValue = stageCases.reduce((s, c) => s + (c.value ?? 0), 0);
              return (
                <div
                  key={stage.id}
                  onDragOver={(e) => { e.preventDefault(); setDragOverStage(stage.id); }}
                  onDragLeave={() => setDragOverStage((s) => (s === stage.id ? null : s))}
                  onDrop={(e) => { e.preventDefault(); onDrop(stage.id); }}
                  className={`w-72 shrink-0 rounded-2xl border bg-[var(--bg)] transition-colors ${
                    dragOverStage === stage.id ? "border-[var(--primary)] bg-[var(--primary-light)]" : "border-[var(--border)]"
                  }`}
                >
                  <div className="px-4 py-3 border-b border-[var(--border)]">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-[var(--text-primary)]">{stage.label}</span>
                      <span className="text-xs font-bold text-[var(--text-muted)] bg-white border border-[var(--border)] rounded-full px-2 py-0.5">
                        {stageCases.length}
                      </span>
                    </div>
                    {stageValue > 0 && (
                      <div className="text-xs text-[var(--text-secondary)] mt-1">{formatCurrencyGBP(stageValue)} total</div>
                    )}
                  </div>

                  <div className="p-2.5 space-y-2.5 min-h-[120px]">
                    {stageCases.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)] text-center py-6">No cases</p>
                    ) : (
                      stageCases.map((c) => (
                        <div
                          key={c.id}
                          draggable
                          onDragStart={() => setDragId(c.id)}
                          onDragEnd={() => setDragId(null)}
                          onClick={() => setModalCase(c)}
                          className={`rounded-xl border border-[var(--border)] bg-white p-3 cursor-grab active:cursor-grabbing shadow-sm hover:border-[var(--primary)] transition group ${
                            dragId === c.id ? "opacity-40" : ""
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="font-semibold text-sm text-[var(--text-primary)] leading-snug">{c.title}</div>
                            <button
                              onClick={(e) => { e.stopPropagation(); onDelete(c.id); }}
                              className="opacity-0 group-hover:opacity-100 text-[var(--text-muted)] hover:text-red-600 transition shrink-0"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                          <div className="flex items-center gap-1.5 mt-1.5 text-xs text-[var(--text-secondary)]">
                            <User size={11} className="shrink-0" />
                            <span className="truncate">{clientName(c.client_id)}</span>
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap mt-2">
                            {c.type && (
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${TYPE_PILL[c.type] ?? "bg-gray-100 text-gray-600"}`}>
                                {humanizeEnum(c.type)}
                              </span>
                            )}
                            {c.value != null && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--bg)] border border-[var(--border)] text-[var(--text-secondary)]">
                                {formatCurrencyGBP(c.value)}
                              </span>
                            )}
                            {c.probability != null && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--bg)] border border-[var(--border)] text-[var(--text-secondary)]">
                                {c.probability}%
                              </span>
                            )}
                          </div>
                          {c.expected_close && (
                            <div className="flex items-center gap-1.5 mt-2 text-[10px] text-[var(--text-muted)]">
                              <Calendar size={10} className="shrink-0" />
                              Expected {formatLongDate(c.expected_close)}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {modalCase && adviserId && (
        <CaseModal
          initial={modalCase === "new" ? null : modalCase}
          adviserId={adviserId}
          clients={clients}
          onClose={() => setModalCase(null)}
          onSaved={async () => { setModalCase(null); await refresh(); }}
        />
      )}
    </>
  );
}

function CaseModal({
  initial,
  adviserId,
  clients,
  onClose,
  onSaved,
}: {
  initial: Case | null;
  adviserId: string;
  clients: { id: string; full_name: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [clientId, setClientId] = useState(initial?.client_id ?? clients[0]?.id ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [type, setType] = useState<CaseType>(initial?.type ?? "mortgage");
  const [stage, setStage] = useState<CaseStage>(initial?.stage ?? "discovery");
  const [value, setValue] = useState(initial?.value != null ? String(initial.value) : "");
  const [probability, setProbability] = useState(initial?.probability != null ? String(initial.probability) : "");
  const [expectedClose, setExpectedClose] = useState(initial?.expected_close?.slice(0, 10) ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId || !title.trim()) {
      setFormError("Client and title are required.");
      return;
    }
    setBusy(true);
    setFormError(null);
    const input: NewCaseInput = {
      client_id: clientId,
      title: title.trim(),
      type,
      stage,
      value: value ? Number(value) : null,
      probability: probability ? Number(probability) : null,
      expected_close: expectedClose || null,
      notes: notes.trim() || null,
    };
    try {
      if (initial) await updateCase(initial.id, input);
      else await createCase(adviserId, input);
      onSaved();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Couldn't save case.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/40 z-40 backdrop-blur-sm" onClick={onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl border border-[var(--border)] shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
          <div className="sticky top-0 bg-white flex items-center justify-between px-6 py-4 border-b border-[var(--border)]">
            <div className="flex items-center gap-2">
              <Briefcase size={16} className="text-[var(--primary)]" />
              <h2 className="font-extrabold text-[var(--text-primary)]">{initial ? "Edit case" : "New case"}</h2>
            </div>
            <button onClick={onClose} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-gray-100 transition">
              <X size={16} />
            </button>
          </div>

          <form onSubmit={onSubmit} className="p-6 space-y-4">
            <Field label="Client *">
              <select value={clientId} onChange={(e) => setClientId(e.target.value)} className={inputCls} required>
                <option value="">— Select client —</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.full_name}</option>
                ))}
              </select>
            </Field>

            <Field label="Case title *">
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Remortgage — 42 Elm Street" className={inputCls} required />
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Type">
                <select value={type} onChange={(e) => setType(e.target.value as CaseType)} className={inputCls}>
                  {CASE_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </Field>
              <Field label="Stage">
                <select value={stage} onChange={(e) => setStage(e.target.value as CaseStage)} className={inputCls}>
                  {STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Value (£)">
                <input type="number" value={value} onChange={(e) => setValue(e.target.value)} placeholder="280000" className={inputCls} />
              </Field>
              <Field label="Probability (%)">
                <input type="number" min="0" max="100" value={probability} onChange={(e) => setProbability(e.target.value)} placeholder="75" className={inputCls} />
              </Field>
            </div>

            <Field label="Expected close">
              <input type="date" value={expectedClose} onChange={(e) => setExpectedClose(e.target.value)} className={inputCls} />
            </Field>

            <Field label="Notes">
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className={`${inputCls} resize-none`} />
            </Field>

            {formError && <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-800">{formError}</div>}

            <div className="flex items-center gap-3 pt-2">
              <button type="submit" disabled={busy} className="flex-1 rounded-lg bg-[var(--primary)] text-white py-2.5 text-sm font-semibold hover:bg-[var(--primary-dark)] disabled:opacity-50 transition">
                {busy ? "Saving…" : initial ? "Save changes" : "Create case"}
              </button>
              <button type="button" onClick={onClose} className="rounded-lg border border-[var(--border)] px-4 py-2.5 text-sm font-semibold hover:bg-gray-50 transition">
                Cancel
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}

const inputCls = "w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm focus:border-[var(--primary)] outline-none transition";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)] block mb-1">{label}</label>
      {children}
    </div>
  );
}
