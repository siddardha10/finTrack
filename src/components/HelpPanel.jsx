// ============================================================
//  HelpPanel — slide-in right panel with page-specific help
// ============================================================

const HELP_CONTENT = {
  dashboard: {
    title: "Dashboard Help",
    icon: "🏠",
    sections: [
      {
        heading: "What you see here",
        items: [
          "Overview of your entire loan portfolio",
          "Cards show total money lent, total collected, outstanding amount and overdue count",
          "The bar chart shows principal vs interest received each month",
          "All figures are based on records you have manually entered",
        ],
      },
      {
        heading: "Recent Transactions",
        items: [
          "Shows the latest payments you have recorded",
          "Click any row to go to that borrower's detail page",
        ],
      },
    ],
  },

  borrowers: {
    title: "Borrowers Help",
    icon: "👥",
    sections: [
      {
        heading: "About this page",
        items: [
          "Each card represents one person you have lent money to",
          "Tap a borrower card to see full details, payment history and options",
          "Use '+ Add Borrower' to register a new loan",
        ],
      },
      {
        heading: "Loan Types",
        items: [
          "Simple Interest — interest on original loan amount every month, never changes",
          "Compound Interest — unpaid interest gets added to principal, next month's interest increases",
          "EMI — fixed amount every month covering both principal and interest until tenure ends",
        ],
      },
      {
        heading: "Interest Type",
        items: [
          "Percentage — e.g. 2% per month on loan amount",
          "Fixed Amount — e.g. ₹500 fixed every month regardless of principal",
        ],
      },
    ],
  },

  monthly: {
    title: "Monthly Collections Help",
    icon: "📅",
    sections: [
      {
        heading: "How to use this page",
        items: [
          "Shows expected interest from each borrower for the selected month",
          "Navigate months using left (◀) and right (▶) arrows",
          "'Interest Due On' is the date by which borrower should pay",
        ],
      },
      {
        heading: "Status meanings",
        items: [
          "✓ Paid — payment recorded for this cycle",
          "⚡ Partial — some amount paid but not full interest",
          "✕ Unpaid — no payment recorded yet",
          "🚨 Overdue — past due date with no payment",
        ],
      },
      {
        heading: "Recording a payment",
        items: [
          "Collect payment from borrower in person or through your own method",
          "Then tap '+ Pay' to record it here",
          "The app does NOT send or receive any money",
          "Past unpaid months remain visible — they do not disappear automatically",
        ],
      },
    ],
  },

  payments: {
    title: "Payments Help",
    icon: "💳",
    sections: [
      {
        heading: "About this page",
        items: [
          "Complete history of all recorded payments across all borrowers",
          "Every entry here means you have already received that money in real life",
        ],
      },
      {
        heading: "Payment types",
        items: [
          "Interest Only — only monthly interest paid, loan balance unchanged",
          "Principal — reduces the loan balance, use when borrower repays part of the loan",
          "Split — both interest and partial principal paid in one entry",
        ],
      },
      {
        heading: "Overpayment",
        items: [
          "If more than interest due is paid, extra is stored as advance credit",
          "Advance credit is applied automatically next month",
        ],
      },
    ],
  },

  penalties: {
    title: "Penalties Help",
    icon: "⚠️",
    sections: [
      {
        heading: "About penalties",
        items: [
          "Penalties are extra charges for late payments — separate from regular interest",
          "They do not add to the loan principal",
          "Record a penalty when you decide to charge a borrower for paying late",
        ],
      },
      {
        heading: "Collecting penalties",
        items: [
          "Use the 'Pay' button on a penalty row after you collect the penalty amount in person",
          "Penalties must be collected by you — the app does not collect them",
        ],
      },
    ],
  },

  reports: {
    title: "Reports Help",
    icon: "📊",
    sections: [
      {
        heading: "About reports",
        items: [
          "Export PDF reports for individual borrowers or your full portfolio",
          "Useful for sharing records or keeping printed copies",
          "Reports reflect only what you have manually entered in the app",
        ],
      },
    ],
  },

  support: {
    title: "Support Help",
    icon: "🆘",
    sections: [
      {
        heading: "Getting help",
        items: [
          "Submit a support ticket if you encounter any issues",
          "Your ticket will be reviewed by the admin",
          "You can view the status of your submitted tickets here",
        ],
      },
    ],
  },
};

export default function HelpPanel({ page, onClose }) {
  const content = HELP_CONTENT[page] || HELP_CONTENT["dashboard"];

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-[90] bg-black/40"
        onClick={onClose}
      />

      {/* Panel */}
      <div
        className="fixed top-0 right-0 bottom-0 z-[95] bg-[var(--bg-card)] border-l border-[var(--border)] shadow-2xl flex flex-col animate-slideInRight"
        style={{ width: "min(320px, 100vw)" }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border)] flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="text-xl">{content.icon}</span>
            <h2 className="font-bold text-sm text-primary">{content.title}</h2>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-muted hover:text-primary hover:bg-[var(--bg-surface)] transition-colors"
            aria-label="Close help"
          >
            ✕
          </button>
        </div>

        {/* Disclaimer banner */}
        <div
          className="mx-4 mt-4 rounded-xl p-3 border flex-shrink-0"
          style={{ background: "rgba(245,158,11,0.08)", borderColor: "rgba(245,158,11,0.3)" }}
        >
          <p className="text-[11px] text-amber-400 font-semibold leading-relaxed">
            ⚠️ Record-keeping only — No real transactions happen here.
            Collect payments in person and update manually.
          </p>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
          {content.sections.map((section, i) => (
            <div key={i}>
              <h3 className="text-xs font-bold text-primary uppercase tracking-wider mb-2.5">
                {section.heading}
              </h3>
              <ul className="space-y-2">
                {section.items.map((item, j) => (
                  <li key={j} className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-400 mt-1.5 flex-shrink-0" />
                    <span className="text-sm text-secondary leading-relaxed">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {/* About section at bottom */}
          <div
            className="rounded-xl p-4 border mt-4"
            style={{ background: "var(--bg-surface)", borderColor: "var(--border)" }}
          >
            <h3 className="text-xs font-bold text-primary mb-3">About FinTrack</h3>
            <div className="space-y-1.5 text-[11px] text-muted">
              <div>Version: 1.0.0</div>
              <div>Free loan record-keeping tool for personal money lenders</div>
              <div>No real money transactions happen through this app</div>
              <div>Your data is stored securely in Firebase — only accessible by you</div>
              <div className="pt-1">
                For help:{" "}
                <a
                  href="mailto:dvsnss2005@gmail.com"
                  className="text-blue-400 hover:underline"
                >
                  dvsnss2005@gmail.com
                </a>
              </div>
            </div>

            {/* Restart tour button */}
            <button
              onClick={() => {
                localStorage.removeItem("welcomeSeen");
                window.location.reload();
              }}
              className="mt-3 w-full py-2 rounded-lg text-xs font-semibold border transition-colors hover:bg-[var(--bg-hover)]"
              style={{
                background: "var(--bg-card)",
                borderColor: "var(--border)",
                color: "var(--text-secondary)",
              }}
            >
              🔄 Restart Welcome Tour
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
