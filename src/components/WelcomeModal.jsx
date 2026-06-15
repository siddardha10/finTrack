// ============================================================
//  WelcomeModal — shown once on first login
//  Stores 'welcomeSeen' in localStorage after dismissal
// ============================================================
import { useState } from "react";

const STEPS = [
  { icon: "➕", title: "Add a Borrower", desc: "Enter their name, phone, loan amount, interest rate and payment schedule." },
  { icon: "📅", title: "Track Monthly Collections", desc: "See who is due, who has paid and who is overdue each month." },
  { icon: "✅", title: "Record Payments Manually", desc: "After collecting money in person, tap \"+ Pay\" to update the record." },
  { icon: "🔔", title: "Get Reminders", desc: "Enable notifications to get alerts 1 day before and on the payment due date." },
];

export default function WelcomeModal({ onClose }) {
  const [step, setStep] = useState(0); // 0 = main, 1 = steps detail (kept simple — single view)

  const handleStart = () => {
    localStorage.setItem("welcomeSeen", "true");
    onClose();
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
        onClick={handleStart}
      >
        {/* Modal card */}
        <div
          className="relative w-full max-w-[480px] rounded-3xl border shadow-2xl overflow-hidden"
          style={{
            background: "var(--bg-card)",
            borderColor: "var(--border)",
            animation: "fadeUp 0.35s ease",
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header gradient bar */}
          <div className="h-1.5 w-full bg-gradient-to-r from-blue-500 via-purple-500 to-indigo-500" />

          <div className="p-6 space-y-5">
            {/* Logo + Title */}
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center font-black text-xl text-white shadow-lg">
                FT
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-primary">Welcome to FinTrack 👋</h2>
                <p className="text-xs text-muted">Personal Loan Record-Keeping Tool</p>
              </div>
            </div>

            {/* What is FinTrack */}
            <div>
              <h3 className="text-sm font-bold text-primary mb-1.5">What is FinTrack?</h3>
              <p className="text-sm text-secondary leading-relaxed">
                FinTrack is a personal loan record-keeping app designed for money lenders.
                It helps you track who owes you money, how much interest is due, and when
                payments are expected.
              </p>
            </div>

            {/* Important disclaimer */}
            <div className="rounded-2xl border p-4 space-y-2" style={{ background: "rgba(245,158,11,0.08)", borderColor: "rgba(245,158,11,0.3)" }}>
              <div className="flex items-center gap-2">
                <span className="text-lg">⚠️</span>
                <span className="text-sm font-bold text-amber-400">Important — Please Read</span>
              </div>
              <ul className="space-y-1.5">
                {[
                  "FinTrack does NOT transfer any money",
                  "FinTrack does NOT process any payments",
                  "All lending and collection happens outside this app — in person or through your own methods",
                  "You must manually mark payments after you physically receive them",
                ].map((item, i) => (
                  <li key={i} className="flex items-start gap-2 text-xs text-secondary">
                    <span className="text-amber-400 font-bold mt-0.5 shrink-0">•</span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            {/* How it works */}
            <div>
              <h3 className="text-sm font-bold text-primary mb-3">How it works in 4 steps</h3>
              <div className="grid grid-cols-2 gap-2">
                {STEPS.map((s, i) => (
                  <div
                    key={i}
                    className="rounded-xl p-3 border"
                    style={{ background: "var(--bg-surface)", borderColor: "var(--border)" }}
                  >
                    <div className="text-xl mb-1.5">{s.icon}</div>
                    <div className="text-xs font-bold text-primary mb-0.5">{s.title}</div>
                    <div className="text-[10px] text-muted leading-relaxed">{s.desc}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* CTA */}
            <button
              onClick={handleStart}
              className="w-full py-3 rounded-xl font-bold text-sm text-white transition-all hover:-translate-y-0.5 active:translate-y-0"
              style={{ background: "linear-gradient(135deg, #3b82f6, #8b5cf6)" }}
            >
              Got it, Let's Start →
            </button>

            <p className="text-[10px] text-center text-muted">
              You can access this guide anytime via the <strong>?</strong> button
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
