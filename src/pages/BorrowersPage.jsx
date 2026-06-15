// ============================================================
//  Borrowers Page — list, add, edit, filter, search
// ============================================================
import { useState, useEffect } from "react";
import { useNavigate, useLocation, useSearchParams } from "react-router-dom";
import { useApp } from "../context/AppContext";
import {
  Modal, StatusBadge, ProgressBar, EmptyState,
  FormInput, FormSelect, FormTextarea, FrequencyPicker, LoanTypePicker
} from "../components/ui";
import { LOAN_TYPES, calculateEmi, calcInterestDue, getLoanTypeLabel } from "../utils/loanCalculations";
import toast from "react-hot-toast";

/** Small muted helper text displayed below a form field */
const HelperText = ({ children }) => (
  <p className="text-[10px] leading-relaxed mt-1" style={{ color: "var(--text-muted)" }}>{children}</p>
);

const COLORS = ["#3b82f6","#10b981","#f59e0b","#8b5cf6","#ef4444","#06b6d4","#ec4899"];
const BLANK = {
  name: "", phone: "", age: "", address: "", occupation: "", aadhaar: "",
  loanType: "simple",
  loanAmount: "", emiAmount: "", tenureMonths: "",
  interestType: "percent", interestValue: "",
  startDate: new Date().toISOString().split("T")[0], dueDate: "",
  payFreq: "monthly", payEvery: 7, notes: "",
};

const BorrowersPage = () => {
  const { borrowers, createBorrower, editBorrower, removeBorrower } = useApp();
  const navigate  = useNavigate();
  const location  = useLocation();
  const [searchParams] = useSearchParams();
  const [filter,  setFilter]  = useState(() => searchParams.get("filter") || "all");
  const [search,  setSearch]  = useState("");
  const [modal,   setModal]   = useState(false);
  const [editing, setEditing] = useState(null); // borrower being edited
  const [form,    setForm]    = useState(BLANK);
  const [saving,  setSaving]  = useState(false);

  // Auto-calculate EMI when type is EMI
  useEffect(() => {
    if (form.loanType !== "emi" || !form.loanAmount || !form.tenureMonths) return;
    const rate = Number(form.interestValue) || 0;
    const emi = calculateEmi(form.loanAmount, rate, form.tenureMonths, form.interestType);
    setForm((f) => (f.emiAmount === emi ? f : { ...f, emiAmount: emi }));
  }, [form.loanType, form.loanAmount, form.tenureMonths, form.interestValue, form.interestType]);

  // Filter + search
  const filtered = borrowers.filter((b) => {
    const matchF = filter === "all" || b.status === filter;
    const q = search.toLowerCase();
    const matchS = !q || b.name?.toLowerCase().includes(q) || b.phone?.includes(q);
    return matchF && matchS;
  });

  const openAdd = () => {
    setEditing(null);
    setForm({ ...BLANK, startDate: new Date().toISOString().split("T")[0] });
    setModal(true);
  };

  useEffect(() => {
    if (location.pathname === "/borrowers/new") openAdd();
  }, [location.pathname]);

  useEffect(() => {
    const f = searchParams.get("filter");
    if (f && ["all", "active", "overdue", "completed"].includes(f)) setFilter(f);
  }, [searchParams]);

  const openEdit = (b, e) => {
    e.stopPropagation();
    setEditing(b);
    setForm({
      name: b.name, phone: b.phone, age: b.age, address: b.address,
      occupation: b.occupation, aadhaar: b.aadhaar || "",
      loanType: b.loanType || "simple",
      loanAmount: b.loanAmount, emiAmount: b.emiAmount,
      tenureMonths: b.tenureMonths ?? "",
      interestType: b.interestType, interestValue: b.interestValue,
      accruedInterest: b.accruedInterest ?? 0,
      startDate: b.startDate, dueDate: b.dueDate,
      payFreq: b.payFreq || "monthly", payEvery: b.payEvery || 7,
      notes: b.notes || "", status: b.status,
      remaining: b.remaining ?? b.loanAmount,
    });
    setModal(true);
  };

  const handleSave = async () => {
    if (!form.name || !form.phone || !form.loanAmount) {
      toast.error("Name, Phone, and Loan Amount are required!");
      return;
    }
    setSaving(true);
    const data = {
      ...form,
      loanAmount:    Number(form.loanAmount),
      emiAmount:     Number(form.emiAmount) || 0,
      tenureMonths:  Number(form.tenureMonths) || 0,
      interestValue: Number(form.interestValue),
      color: editing?.color || COLORS[Math.floor(Math.random() * COLORS.length)],
    };
    if (editing) {
      data.remaining = Number(form.remaining ?? form.loanAmount);
      data.accruedInterest = Number(form.accruedInterest ?? 0);
      await editBorrower(editing.id, data);
    } else {
      await createBorrower(data);
    }
    setSaving(false);
    setModal(false);
  };

  const handleDelete = async (b, e) => {
    e.stopPropagation();
    if (!window.confirm(`Delete ${b.name}? This cannot be undone.`)) return;
    await removeBorrower(b.id);
  };

  const counts = {
    all: borrowers.length,
    active:    borrowers.filter(b => b.status === "active").length,
    overdue:   borrowers.filter(b => b.status === "overdue").length,
    completed: borrowers.filter(b => b.status === "completed").length,
  };

  return (
    <div className="page-fade space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted">🔍</span>
          <input
            className="input-field pl-9"
            placeholder="Search by name or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <button className="btn-primary shrink-0" onClick={openAdd}>
          + Add Borrower
        </button>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-1 p-1 bg-[var(--bg-surface)] rounded-xl w-fit">
        {["all","active","overdue","completed"].map((f) => (
          <button
            key={f}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              filter === f
                ? "bg-[var(--bg-card)] text-primary shadow"
                : "text-muted hover:text-secondary"
            }`}
            onClick={() => setFilter(f)}
          >
            {f.charAt(0).toUpperCase() + f.slice(1)} ({counts[f]})
          </button>
        ))}
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <EmptyState
          icon="👥"
          title="No borrowers found"
          sub="Try a different filter or add a new borrower"
          action={<button className="btn-primary mx-auto" onClick={openAdd}>+ Add First Borrower</button>}
        />
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((b, i) => {
            const pct = Math.max(
              0,
              Math.min(
                100,
                b.loanAmount
                  ? Math.round(((b.loanAmount - (b.remaining || 0)) / b.loanAmount) * 100)
                  : 0
              )
            );
            const barColor =
              b.status === "overdue" ? "#ef4444" :
              b.status === "completed" ? "#10b981" : "#3b82f6";

            return (
              <div
                key={b.id}
                className="card cursor-pointer transition-all duration-300 hover:-translate-y-1 hover:border-blue-500/50 hover:shadow-[0_8px_32px_rgba(59,130,246,0.15)]"
                style={{ animationDelay: `${i * 0.04}s` }}
                onClick={() => navigate(`/borrowers/${b.id}`)}
              >
                {/* Head */}
                <div className="flex items-center gap-3 mb-4">
                  <div
                    className="w-11 h-11 rounded-xl flex items-center justify-center font-extrabold text-lg text-white flex-shrink-0"
                    style={{ background: b.color || "#3b82f6" }}
                  >
                    {b.name?.[0]}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-sm text-primary truncate">{b.name}</div>
                    <div className="text-xs text-muted truncate">📞 {b.phone} · {b.occupation}</div>
                  </div>
                  <StatusBadge status={b.status} />
                </div>

                {/* Progress */}
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-muted">Loan Progress</span>
                  <span className="font-bold text-primary">{pct}%</span>
                </div>
                <ProgressBar pct={pct} color={barColor} />
                <div className="flex justify-between text-xs text-muted mt-1">
                  <span>₹{((b.loanAmount - (b.remaining || 0))/1000).toFixed(1)}K paid</span>
                  <span>₹{((b.remaining || 0)/1000).toFixed(1)}K left</span>
                </div>

                {/* Key stats — Principal & Interest big */}
                <div className="grid grid-cols-2 gap-2 mt-3">
                  <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-3">
                    <div className="text-[10px] text-amber-400/70 font-bold uppercase tracking-wide mb-1">Principal Owed</div>
                    <div className="text-lg font-extrabold text-amber-400">₹{(b.remaining||0).toLocaleString()}</div>
                  </div>
                  <div className="bg-purple-500/10 border border-purple-500/20 rounded-xl p-3">
                    <div className="text-[10px] text-purple-400/70 font-bold uppercase tracking-wide mb-1">
                      {b.loanType === "emi" ? "EMI" : `Interest/${b.payFreq === 'weekly' ? 'wk' : b.payFreq === 'daily' ? 'day' : b.payFreq === 'biweekly' ? '2wk' : 'mo'}`}
                    </div>
                    <div className="text-lg font-extrabold text-purple-400">
                      {b.loanType === "emi" ? `₹${(b.emiAmount||0).toLocaleString()}` : `₹${calcInterestDue(b).toLocaleString()}`}
                    </div>
                  </div>
                </div>

                {/* Secondary info */}
                <div className="grid grid-cols-3 gap-1.5 mt-1.5">
                  {[
                    { l: "Type", v: getLoanTypeLabel(b.loanType) },
                    { l: "Due Date", v: b.dueDate || "—" },
                    { l: "Frequency", v: b.payFreq || "Monthly" },
                  ].map(({ l, v }) => (
                    <div key={l} className="bg-[var(--bg-surface)] rounded-lg p-2">
                      <div className="text-[9px] text-muted font-semibold uppercase tracking-wide">{l}</div>
                      <div className="text-[11px] font-bold text-primary mt-0.5 truncate">{v}</div>
                    </div>
                  ))}
                </div>

                {b.status === "overdue" && (
                  <div className="mt-3 p-2.5 rounded-lg bg-red-500/8 border border-red-500/20 text-xs text-red-400">
                    ⚠️ Overdue — contact immediately
                  </div>
                )}
                {(b.advanceCredit ?? 0) > 0 && (
                  <div className="mt-2 p-2 rounded-lg bg-emerald-500/8 border border-emerald-500/20 text-xs text-emerald-400 font-semibold">
                    💳 ₹{b.advanceCredit.toLocaleString()} credit available
                  </div>
                )}

                {/* Actions */}
                <div className="flex gap-2 mt-3 pt-3 border-t border-[var(--border)]">
                  <button
                    className="btn-secondary flex-1 justify-center text-xs py-1.5"
                    onClick={(e) => { e.stopPropagation(); navigate(`/borrowers/${b.id}`); }}
                  >
                    View Details
                  </button>
                  <button
                    className="btn-secondary px-3 text-xs"
                    onClick={(e) => openEdit(b, e)}
                    title="Edit"
                  >✏️</button>
                  <button
                    className="btn-secondary px-3 text-xs text-red-400 hover:text-red-300"
                    onClick={(e) => handleDelete(b, e)}
                    title="Delete"
                  >🗑</button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── ADD / EDIT MODAL ─────────────────────────────── */}
      {modal && (
        <Modal
          title={editing ? "Edit Borrower" : "Add New Borrower"}
          onClose={() => setModal(false)}
          footer={
            <>
              <button className="btn-secondary" onClick={() => setModal(false)}>Cancel</button>
              <button className="btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? "Saving..." : editing ? "Update" : "Save Borrower"}
              </button>
            </>
          }
        >
          <div className="space-y-4">
            {/* Personal */}
            <p className="text-xs font-bold text-muted uppercase tracking-wider">Personal Info</p>
            <div className="space-y-3">
              <FormInput name="name" label="Full Name *" placeholder="e.g. Suresh Reddy" autoComplete="name" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} />
              <div className="grid grid-cols-2 gap-3">
                <FormInput name="phone" label="Phone *" placeholder="10-digit mobile" autoComplete="tel" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} />
                <FormInput label="Age" type="number" placeholder="Age" value={form.age} onChange={e=>setForm({...form,age:e.target.value})} />
              </div>
              <FormInput name="address" label="Address" placeholder="Full address" autoComplete="street-address" value={form.address} onChange={e=>setForm({...form,address:e.target.value})} />
              <div className="grid grid-cols-2 gap-3">
                <FormInput label="Occupation" placeholder="Job / Business" value={form.occupation} onChange={e=>setForm({...form,occupation:e.target.value})} />
                <FormInput label="Aadhaar / PAN" placeholder="ID number" value={form.aadhaar} onChange={e=>setForm({...form,aadhaar:e.target.value})} />
              </div>
            </div>

            {/* Loan type */}
            <p className="text-xs font-bold text-muted uppercase tracking-wider pt-2 border-t border-[var(--border)]">Loan Type &amp; Terms</p>
            <LoanTypePicker
              value={form.loanType}
              onChange={(loanType) => setForm({ ...form, loanType })}
              types={LOAN_TYPES}
            />

            <div className="space-y-3">
              <div>
                <FormInput label="Loan Amount (Principal) *" type="number" placeholder="₹ Enter loan amount" value={form.loanAmount} onChange={e=>setForm({...form,loanAmount:e.target.value})} />
                <HelperText>Enter the actual amount of cash you handed to this borrower.</HelperText>
              </div>
              <div>
                <FormSelect label="Interest Type" value={form.interestType} onChange={e=>setForm({...form,interestType:e.target.value})}>
                  <option value="percent">Percentage (% per {form.payFreq === 'weekly' ? 'week' : form.payFreq === 'daily' ? 'day' : form.payFreq === 'biweekly' ? '2 weeks' : form.payFreq === 'quarterly' ? 'quarter' : 'month'})</option>
                  <option value="fixed">Fixed ₹ per {form.payFreq === 'weekly' ? 'week' : form.payFreq === 'daily' ? 'day' : form.payFreq === 'biweekly' ? '2 weeks' : form.payFreq === 'quarterly' ? 'quarter' : 'month'}</option>
                </FormSelect>
                <HelperText>
                  {form.interestType === "percent"
                    ? "Percentage of loan amount charged as interest. Example: 2% on ₹10,000 = ₹200 per month."
                    : "Fixed rupee amount charged every month regardless of remaining balance."}
                </HelperText>
              </div>
              <div>
                <FormInput
                  label={(() => {
                    const freqWord = form.payFreq === 'weekly' ? 'week' : form.payFreq === 'daily' ? 'day' : form.payFreq === 'biweekly' ? '2 weeks' : form.payFreq === 'quarterly' ? 'quarter' : form.payFreq === 'custom' ? 'period' : 'month';
                    return form.interestType === "percent"
                      ? `Interest Rate (% / ${freqWord})`
                      : `Fixed Interest (₹ / ${freqWord})`;
                  })()}
                  type="number"
                  step="0.1"
                  placeholder={form.loanType === "emi" ? "e.g. 2" : "e.g. 2 or 500"}
                  value={form.interestValue}
                  onChange={e=>setForm({...form,interestValue:e.target.value})}
                />
                <HelperText>
                  {form.interestType === "percent"
                    ? `Percentage of loan amount charged as interest every ${form.payFreq === 'weekly' ? 'week' : form.payFreq === 'daily' ? 'day' : 'month'}. Example: 2% on ₹10,000 = ₹200.`
                    : `Fixed rupee amount charged every ${form.payFreq === 'weekly' ? 'week' : form.payFreq === 'daily' ? 'day' : 'month'} regardless of remaining balance.`}
                </HelperText>
              </div>
              {form.loanType === "emi" && (
                <>
                  <div>
                    <FormInput label="Tenure (months) *" type="number" placeholder="e.g. 12" value={form.tenureMonths} onChange={e=>setForm({...form,tenureMonths:e.target.value})} />
                    <HelperText>Only for EMI loans — number of months until loan is fully repaid.</HelperText>
                  </div>
                  <div className="p-3 bg-blue-500/10 border border-blue-500/25 rounded-xl">
                    <div className="text-xs text-muted">Calculated monthly EMI</div>
                    <div className="text-lg font-extrabold text-blue-400">
                      ₹{(Number(form.emiAmount) || 0).toLocaleString()}
                    </div>
                    <div className="text-[10px] text-muted mt-1">
                      Formula: standard EMI on principal, rate, and tenure
                    </div>
                  </div>
                </>
              )}
              {form.loanType === "simple" && (
                <div className="p-3 bg-[var(--bg-surface)] rounded-xl text-xs text-secondary">
                  <strong className="text-primary">Simple interest:</strong> each {form.payFreq === 'weekly' ? 'week' : form.payFreq === 'daily' ? 'day' : form.payFreq === 'biweekly' ? '2 weeks' : 'month'}, interest = principal × rate%.
                  Pay interest separately; principal only drops when you record a principal payment.
                </div>
              )}
              {form.loanType === "compound" && (
                <div className="p-3 bg-[var(--bg-surface)] rounded-xl text-xs text-secondary">
                  <strong className="text-primary">Compound interest:</strong> if {form.payFreq === 'weekly' ? 'weekly' : form.payFreq === 'daily' ? 'daily' : 'monthly'} interest is not fully paid,
                  unpaid amount is added to <strong>principal</strong> (loan amount grows).
                </div>
              )}
              {editing && (
                <div className="grid grid-cols-2 gap-3">
                  <FormInput label="Principal still owed" type="number" value={form.remaining} onChange={e=>setForm({...form,remaining:e.target.value})} />
                  <FormInput label="Unpaid interest balance" type="number" value={form.accruedInterest ?? 0} onChange={e=>setForm({...form,accruedInterest:e.target.value})} />
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <FormInput label="Start Date" type="date" value={form.startDate} onChange={e=>setForm({...form,startDate:e.target.value})} />
                  <HelperText>The date you handed over the money. Due dates are calculated from this date.</HelperText>
                </div>
                <FormInput label="Due Date" type="date" value={form.dueDate} onChange={e=>setForm({...form,dueDate:e.target.value})} />
              </div>
            </div>

            {/* Frequency */}
            <FrequencyPicker
              value={form.payFreq}
              customDays={form.payEvery}
              onChange={(v) => setForm({ ...form, payFreq: v })}
              onCustomDaysChange={(v) => setForm({ ...form, payEvery: v })}
            />

            {/* Notes */}
            <FormTextarea label="Notes" placeholder="Any additional notes..." value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} />
          </div>
        </Modal>
      )}
    </div>
  );
};

export default BorrowersPage;
