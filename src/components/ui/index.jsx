// ============================================================
//  Reusable UI building blocks
// ============================================================

// ── Stat Card ────────────────────────────────────────────────
export const StatCard = ({ label, value, icon, color = "blue", sub }) => {
  const colors = {
    blue:    { bg: "bg-gradient-to-br from-blue-600/20 to-blue-500/10", text: "text-blue-400", icon: "bg-blue-500/20" },
    emerald: { bg: "bg-gradient-to-br from-emerald-600/20 to-emerald-500/10", text: "text-emerald-400", icon: "bg-emerald-500/20" },
    amber:   { bg: "bg-gradient-to-br from-amber-600/20 to-amber-500/10", text: "text-amber-400", icon: "bg-amber-500/20" },
    red:     { bg: "bg-gradient-to-br from-red-600/20 to-red-500/10", text: "text-red-400", icon: "bg-red-500/20" },
    purple:  { bg: "bg-gradient-to-br from-purple-600/20 to-purple-500/10", text: "text-purple-400", icon: "bg-purple-500/20" },
  };
  const c = colors[color];
  return (
    <div className={`stat-card group ${c.bg} border border-[var(--border)]/80`}>
      <div className={`absolute top-4 right-4 w-10 h-10 rounded-xl flex items-center justify-center text-lg ${c.icon}`}>
        {icon}
      </div>
      <div className="text-xs font-bold text-muted uppercase tracking-wider mb-2">{label}</div>
      <div className={`text-2xl font-extrabold ${c.text} mb-1`}>{value}</div>
      {sub && <div className="text-xs text-secondary">{sub}</div>}
    </div>
  );
};

// ── Status Badge ─────────────────────────────────────────────
export const StatusBadge = ({ status }) => {
  const map = {
    active:    { cls: "badge-active",    label: "● Active" },
    overdue:   { cls: "badge-overdue",   label: "● Overdue" },
    completed: { cls: "badge-completed", label: "● Completed" },
    pending:   { cls: "badge-pending",   label: "● Pending" },
  };
  const { cls, label } = map[status] || map.pending;
  return <span className={cls}>{label}</span>;
};

// ── Progress Bar ─────────────────────────────────────────────
export const ProgressBar = ({ pct, color = "#3b82f6", height = 6 }) => (
  <div className="w-full rounded-full overflow-hidden" style={{ height, background: "#252d3d" }}>
    <div
      className="h-full rounded-full transition-all duration-1000 ease-out"
      style={{ width: `${Math.min(100, pct)}%`, background: color }}
    />
  </div>
);

// ── Modal ────────────────────────────────────────────────────
export const Modal = ({ title, onClose, children, footer }) => (
  <div
    className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center sm:p-4"
    onClick={(e) => e.target === e.currentTarget && onClose()}
  >
    <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-t-2xl sm:rounded-2xl w-full sm:max-w-lg max-h-[92vh] flex flex-col animate-[fadeUp_0.25s_ease]">
      {/* Header */}
      <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-[var(--border)] flex-shrink-0">
        <h2 className="font-bold text-base text-primary">{title}</h2>
        <button
          onClick={onClose}
          className="w-8 h-8 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-secondary hover:text-primary transition-colors flex items-center justify-center text-sm"
        >✕</button>
      </div>
      {/* Body */}
      <div className="px-4 sm:px-6 py-4 overflow-y-auto flex-1">{children}</div>
      {/* Footer */}
      {footer && (
        <div className="px-4 sm:px-6 py-4 border-t border-[var(--border)] flex gap-3 justify-end flex-shrink-0">
          {footer}
        </div>
      )}
    </div>
  </div>
);

// ── Form Input ───────────────────────────────────────────────
const generateIdFromLabel = (label) => {
  if (!label) return `field-${Math.random().toString(36).slice(2,8)}`;
  return label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') + '-' + Math.random().toString(36).slice(2,5);
};

const getDefaultAutocomplete = (label) => {
  if (!label) return 'off';
  const normalized = label.toLowerCase();
  if (normalized.includes('email')) return 'email';
  if (normalized.includes('phone') || normalized.includes('mobile')) return 'tel';
  if (normalized.includes('name')) return 'name';
  if (normalized.includes('address')) return 'street-address';
  if (normalized.includes('city')) return 'address-level2';
  if (normalized.includes('state') || normalized.includes('province')) return 'address-level1';
  if (normalized.includes('zip') || normalized.includes('postal') || normalized.includes('pincode')) return 'postal-code';
  return 'off';
};

export const FormInput = ({ label, id, name, autoComplete, ...props }) => {
  const fid = id || name || generateIdFromLabel(label);
  const ac = autoComplete || getDefaultAutocomplete(label);
  return (
    <div>
      <label className="label" htmlFor={fid}>{label}</label>
      <input id={fid} name={name || fid} autoComplete={ac} className="input-field" {...props} />
    </div>
  );
};

export const FormSelect = ({ label, children, id, name, ...props }) => {
  const fid = id || name || generateIdFromLabel(label);
  return (
    <div>
      <label className="label" htmlFor={fid}>{label}</label>
      <select id={fid} name={name || fid} className="input-field cursor-pointer" {...props}>{children}</select>
    </div>
  );
};

export const FormTextarea = ({ label, id, name, autoComplete, ...props }) => {
  const fid = id || name || generateIdFromLabel(label);
  const ac = autoComplete || (label && label.toLowerCase().includes('address') ? 'street-address' : 'off');
  return (
    <div>
      <label className="label" htmlFor={fid}>{label}</label>
      <textarea id={fid} name={name || fid} autoComplete={ac} className="input-field resize-y min-h-[80px]" {...props} />
    </div>
  );
};

// ── Empty State ──────────────────────────────────────────────
export const EmptyState = ({ icon = "📋", title, sub, action }) => (
  <div className="text-center py-16">
    <div className="text-5xl mb-3 opacity-40">{icon}</div>
    <div className="text-base font-semibold text-secondary mb-1">{title}</div>
    {sub && <div className="text-sm text-muted mb-4">{sub}</div>}
    {action}
  </div>
);

// ── Frequency Picker ─────────────────────────────────────────
const FREQS = [
  { id: "daily",     icon: "📅", label: "Daily",     desc: "Every day" },
  { id: "weekly",    icon: "📆", label: "Weekly",    desc: "Every 7 days" },
  { id: "biweekly",  icon: "🗓", label: "Bi-Weekly", desc: "Every 14 days" },
  { id: "monthly",   icon: "📋", label: "Monthly",   desc: "Once a month" },
  { id: "quarterly", icon: "📊", label: "Quarterly", desc: "Every 3 months" },
  { id: "custom",    icon: "⚙️", label: "Custom",    desc: "Set your own" },
];

// ── Loan Type Picker ───────────────────────────────────────────
export const LoanTypePicker = ({ value, onChange, types }) => (
  <div>
    <label className="label">Loan Type *</label>
    <p className="text-xs text-muted mb-2">Choose how interest is calculated for this loan</p>
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
      {types.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => onChange(t.id)}
          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
            value === t.id
              ? "border-blue-500 bg-blue-500/10"
              : "border-[var(--border)] hover:border-[var(--hover)]"
          }`}
        >
          <div className="text-xl mb-1">{t.icon}</div>
          <div className={`text-xs font-bold ${value === t.id ? "text-blue-400" : "text-primary"}`}>
            {t.label}
          </div>
          <div className="text-[10px] text-muted mt-0.5 leading-snug">{t.desc}</div>
        </button>
      ))}
    </div>
  </div>
);

// ── Payment allocation (principal vs interest) ─────────────────
export const PaymentAllocationPicker = ({
  allocation,
  onAllocationChange,
  amount,
  onAmountChange,
  principalPortion,
  onPrincipalPortionChange,
  interestPortion,
  onInterestPortionChange,
  interestDue,
  emiAmount,
  loanType,
}) => (
  <div className="space-y-3">
    <label className="label">
      {loanType === "emi" ? "This payment applies to *" : "Payment applies to *"}
    </label>
    <div className="grid grid-cols-3 gap-2">
      {[
        { id: "interest", label: "Interest", sub: "Principal unchanged", color: "purple" },
        { id: "principal", label: "Principal", sub: "Reduces loan", color: "emerald" },
        { id: "split", label: "Both", sub: "Split amounts", color: "blue" },
      ].map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onAllocationChange(opt.id)}
          className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
            allocation === opt.id
              ? `border-${opt.color}-500 bg-${opt.color}-500/10`
              : "border-[var(--border)] hover:border-[var(--hover)]"
          } ${allocation === opt.id ? (opt.id === "interest" ? "border-purple-500 bg-purple-500/10" : opt.id === "principal" ? "border-emerald-500 bg-emerald-500/10" : "border-blue-500 bg-blue-500/10") : ""}`}
        >
          <div className={`text-xs font-bold leading-tight ${allocation === opt.id ? "text-primary" : "text-secondary"}`}>
            {opt.label}
          </div>
          <div className="text-[10px] text-muted leading-tight mt-0.5">{opt.sub}</div>
        </button>
      ))}
    </div>
    {interestDue > 0 && allocation === "interest" && (
      <p className="text-xs text-purple-400">
        Interest due this period: ₹{interestDue.toLocaleString()}
      </p>
    )}
    {loanType === "emi" && emiAmount > 0 && (
      <p className="text-xs text-blue-400">Scheduled EMI: ₹{emiAmount.toLocaleString()}</p>
    )}
    {allocation !== "split" ? (
      <FormInput
        label="Amount *"
        type="number"
        value={amount}
        onChange={(e) => onAmountChange(e.target.value)}
        placeholder="₹"
      />
    ) : (
      <div className="form-grid">
        <FormInput
          label="To interest"
          type="number"
          value={interestPortion}
          onChange={(e) => onInterestPortionChange(e.target.value)}
        />
        <FormInput
          label="To principal"
          type="number"
          value={principalPortion}
          onChange={(e) => onPrincipalPortionChange(e.target.value)}
        />
      </div>
    )}
  </div>
);

export const FrequencyPicker = ({ value, customDays, onChange, onCustomDaysChange }) => (
  <div>
    <label className="label">Payment Frequency</label>
    <div className="grid grid-cols-3 gap-2 mb-3">
      {FREQS.map((f) => (
        <button
          key={f.id}
          type="button"
          onClick={() => onChange(f.id)}
          className={`p-3 rounded-xl border text-center transition-all cursor-pointer ${
            value === f.id
              ? "border-blue-500 bg-blue-500/10 text-blue-400"
              : "border-[var(--border)] hover:border-[var(--hover)] text-secondary hover:text-primary"
          }`}
        >
          <div className="text-xl mb-1">{f.icon}</div>
          <div className="text-xs font-bold">{f.label}</div>
          <div className="text-[10px] text-muted mt-0.5">{f.desc}</div>
        </button>
      ))}
    </div>
    {value === "custom" && (
        <div className="flex items-center gap-3 p-3 bg-[var(--bg-surface)] rounded-xl border border-[var(--border)]">
          <span className="text-sm text-secondary">Every</span>
        <input
          type="number"
          min="1"
          max="365"
          value={customDays}
          onChange={(e) => onCustomDaysChange(Number(e.target.value))}
          className="input-field w-20 text-center"
        />
        <span className="text-sm text-secondary">days</span>
      </div>
    )}
  </div>
);
