import { Check } from "lucide-react";

export interface TrackerStep {
  id: string;
  label: string;
  status: "completed" | "active" | "locked";
  subtext: string;
}

export function StepTracker({ steps }: { steps: TrackerStep[] }) {
  return (
    <div className="flex items-center bg-white border border-[var(--border)] rounded-2xl px-7 py-5 shadow-[0_1px_2px_rgba(21,19,29,0.03)]">
      {steps.map((step, i) => (
        <div key={step.id} className="flex items-center flex-1 last:flex-none">
          <div className={`flex items-center gap-3.5 ${step.status === "locked" ? "opacity-45" : ""}`}>
            <div
              className={`w-[38px] h-[38px] rounded-full flex items-center justify-center shrink-0 ${
                step.status === "completed"
                  ? "bg-[var(--success)]"
                  : step.status === "active"
                  ? "bg-gradient-to-br from-[var(--primary)] to-[var(--primary-dark)] shadow-[0_0_0_5px_rgba(91,61,245,0.13)]"
                  : "bg-white border-2 border-[var(--border)]"
              }`}
            >
              {step.status === "completed" ? (
                <Check size={18} strokeWidth={2.5} className="text-white" />
              ) : (
                <span className={`font-bold text-sm ${step.status === "active" ? "text-white" : "text-[var(--text-muted)]"}`}>
                  {i + 1}
                </span>
              )}
            </div>
            <div>
              <div className="font-heading text-sm font-bold text-[var(--text-primary)]">{step.label}</div>
              <div
                className={`text-xs font-semibold mt-0.5 ${
                  step.status === "completed"
                    ? "text-[var(--success)]"
                    : step.status === "active"
                    ? "text-[var(--primary)]"
                    : "text-[var(--text-muted)] font-medium"
                }`}
              >
                {step.subtext}
              </div>
            </div>
          </div>
          {i < steps.length - 1 && (
            <div
              className="flex-1 h-0.5 mx-5"
              style={
                step.status === "completed"
                  ? { background: "var(--success)" }
                  : { backgroundImage: "repeating-linear-gradient(90deg, var(--border) 0 6px, transparent 6px 12px)" }
              }
            />
          )}
        </div>
      ))}
    </div>
  );
}
