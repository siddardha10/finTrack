// ============================================================
//  Borrower Detail Page
// ============================================================
import { useState, useEffect } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { getPaymentDate, generateBillingCycles, getCycleAmountDue, inferPaymentLateDays, inferPaymentCycleInfo } from "../utils/helpers";
import {
  calcInterestDue,
  getLoanTypeLabel,
  buildPaymentPayload,
  paymentToForm,
  defaultPaymentForm,
  getPaymentSplit,
  computeUnpaidPartialInterest,
} from "../utils/loanCalculations";
import { Modal, StatusBadge, ProgressBar, FormInput, FormSelect, PaymentAllocationPicker } from "../components/ui";
import toast from "react-hot-toast";

const CYCLE_MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

const paymentSummary = (p) => {
  if (p.type === "Interest Capitalized" || p.allocation === "capitalize") {
    return `₹${(p.amount || 0).toLocaleString()} added to principal (compound)`;
  }
  if (p.interestShortfall > 0) {
    return `Partial interest — ₹${p.interestShortfall.toLocaleString()} still unpaid this month`;
  }
  const split = getPaymentSplit(p);
  if (split.interest > 0 && split.principal > 0) {
    return `₹${split.interest.toLocaleString()} interest + ₹${split.principal.toLocaleString()} principal`;
  }
  if (split.interest > 0) return "Paid toward interest — principal unchanged";
  return p.note || "Paid toward principal";
};

const getCycleLabel = (p) => {
  if (p.cycleMonth !== undefined && p.cycleMonth !== null &&
      p.cycleYear  !== undefined && p.cycleYear  !== null) {
    return `${CYCLE_MONTHS[p.cycleMonth]} ${p.cycleYear}`;
  }
  return null;
};

const LateBadge = ({ lateDays }) => {
  if (!lateDays || lateDays <= 0) return null;
  return (
    <span className="ml-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-red-500/15 text-red-400">
      {lateDays}d late
    </span>
  );
};

const BorrowerDetailPage = () => {
  const { id }    = useParams();
  const navigate  = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    borrowers, recordPayment, editPayment, deletePayment, recordPenalty, editPenalty, removePenalty, editBorrower,
    checkCompoundCapitalize, accrueInterest,
  } = useApp();

  const [borrower, setBorrower] = useState(null);
  const [payments, setPayments] = useState([]);
  const [penalties, setPenalties] = useState([]);
  const [payModal, setPayModal]   = useState(false);
  const [editingPaymentId, setEditingPaymentId] = useState(null);
  const [penModal, setPenModal]   = useState(false);
  const [editingPenaltyId, setEditingPenaltyId] = useState(null);
  const [payForm, setPayForm]     = useState(defaultPaymentForm(null));
  const [penForm, setPenForm]     = useState({ type: "fixed", value: "", date: new Date().toISOString().split("T")[0], reason: "" });
  const [saving, setSaving]       = useState(false);

  useEffect(() => {
    const b = borrowers.find(x => x.id === id);
    if (b) {
      setBorrower(b);
      setPayments(b.payments || []);
      setPenalties(b.penalties || []);
      if (b.loanType === "compound") {
        checkCompoundCapitalize(b.id);
      }
    }
  }, [id, borrowers, checkCompoundCapitalize]);

  useEffect(() => {
    const editId = searchParams.get("editPayment");
    if (!editId || !payments.length) return;
    const p = payments.find((x) => x.id === editId);
    if (p && borrower) {
      setEditingPaymentId(p.id);
      setPayForm(paymentToForm(p, borrower));
      setPayModal(true);
      setSearchParams({}, { replace: true });
    }
  }, [payments, searchParams, setSearchParams, borrower]);

  if (!borrower) return (
    <div className="page-fade flex items-center justify-center py-20 text-muted">
      Loading borrower...
    </div>
  );

  const pct = Math.max(
    0,
    Math.min(
      100,
      borrower.loanAmount
        ? Math.round(((borrower.loanAmount - (borrower.remaining || 0)) / borrower.loanAmount) * 100)
        : 0
    )
  );

  const interestDue = calcInterestDue(borrower);
  const unpaidPartial = computeUnpaidPartialInterest(borrower, payments);
  const interestPaidMonth = borrower.interestPaidThisPeriod ?? 0;
  const advanceCredit = borrower.advanceCredit ?? 0;

  const openAddPayment = () => {
    const now = new Date();
    setEditingPaymentId(null);
    setPayForm(defaultPaymentForm(borrower, now.getMonth(), now.getFullYear(), null));
    setPayModal(true);
  };

  const openEditPayment = (p) => {
    if (p.type === "Interest Accrual" || p.type === "Interest Capitalized") {
      toast.error("Capitalized interest entries cannot be edited.");
      return;
    }
    setEditingPaymentId(p.id);
    setPayForm(paymentToForm(p, borrower));
    setPayModal(true);
  };

  const closePayModal = () => {
    setPayModal(false);
    setEditingPaymentId(null);
  };

  const handlePaymentSave = async () => {
    const data = buildPaymentPayload(payForm, borrower);
    if (data.amount <= 0) {
      toast.error("Enter a valid payment amount!");
      return;
    }
    setSaving(true);
    const ok = editingPaymentId
      ? await editPayment(borrower.id, editingPaymentId, data)
      : await recordPayment(borrower.id, data);
    setSaving(false);
    if (ok) closePayModal();
  };


  const handlePenalty = async () => {
    if (!penForm.value) { toast.error("Enter penalty value!"); return; }
    const amount = penForm.type === "percent"
      ? Math.round((borrower.emiAmount || 0) * Number(penForm.value) / 100)
      : Number(penForm.value);
    setSaving(true);
    
    if (editingPenaltyId) {
      await editPenalty(borrower.id, editingPenaltyId, { ...penForm, amount, value: Number(penForm.value) });
    } else {
      await recordPenalty(borrower.id, { ...penForm, amount, value: Number(penForm.value) });
    }
    
    setSaving(false);
    setPenModal(false);
    setEditingPenaltyId(null);
  };

  const openAddPenalty = () => {
    setEditingPenaltyId(null);
    setPenForm({ type: "fixed", value: "", date: new Date().toISOString().split("T")[0], reason: "" });
    setPenModal(true);
  };

  const openEditPenalty = (p) => {
    setEditingPenaltyId(p.id);
    setPenForm({
      type: p.type || "fixed",
      value: p.value || (p.type === "percent" ? (p.amount / (borrower.emiAmount || 100) * 100) : p.amount),
      date: p.date || new Date().toISOString().split("T")[0],
      reason: p.reason || "",
    });
    setPenModal(true);
  };

  const closePenModal = () => {
    setPenModal(false);
    setEditingPenaltyId(null);
  };

  const markCompleted = async () => {
    if (!window.confirm("Mark this loan as completed?")) return;
    await editBorrower(borrower.id, { status: "completed", remaining: 0, accruedInterest: 0 });
  };

  const freqLabel = (freq) => {
    const map = { daily: '/day', weekly: '/week', biweekly: '/2 weeks', monthly: '/month', quarterly: '/quarter', custom: '/period' };
    return map[freq] || '/month';
  };

  const interest = borrower.interestType === "percent"
    ? `${borrower.interestValue}% ${freqLabel(borrower.payFreq)}`
    : `₹${borrower.interestValue} ${freqLabel(borrower.payFreq)}`;

  const periodLabel = (freq) => {
    const map = { daily: 'day', weekly: 'week', biweekly: '2-week', monthly: 'month', quarterly: 'quarter', custom: 'period' };
    return map[freq] || 'month';
  };

  return (
    <div className="page-fade space-y-4 w-full overflow-x-hidden">
      {/* Back */}
      <button
        className="flex items-center gap-2 text-sm text-secondary hover:text-primary transition-colors"
        onClick={() => navigate("/borrowers")}
      >
        ← Back to Borrowers
      </button>

      {/* Overdue alert */}
      {borrower.status === "overdue" && (
        <div className="p-4 rounded-xl bg-red-500/8 border border-red-500/25 text-red-400 text-sm flex gap-3">
          <span>⚠️</span>
          <span>This borrower has <strong>overdue payments</strong>. Contact them or add a penalty.</span>
        </div>
      )}

      {/* Unpaid partial alert */}
      {unpaidPartial > 0 && (
        <div className="p-4 rounded-xl bg-amber-500/8 border border-amber-500/30 text-amber-300 text-sm flex items-center gap-3">
          <span>⚡</span>
          <div className="flex-1">
            <strong>₹{unpaidPartial.toLocaleString()}</strong> unpaid interest from this month · Still pending from ₹{interestDue.toLocaleString()} due
          </div>
          {borrower.loanType === "compound" && (
            <button
              className="btn-secondary text-xs px-2 py-1 whitespace-nowrap"
              onClick={() => accrueInterest(borrower.id)}
              title="Add unpaid interest to principal"
            >
              Add to Principal
            </button>
          )}
        </div>
      )}

      {/* Header card */}
      <div className="card space-y-3 overflow-hidden">
        {/* Top row: avatar + name + badge */}
        <div className="flex items-center gap-3">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center font-black text-xl text-white flex-shrink-0"
            style={{ background: borrower.color || "#3b82f6" }}
          >
            {borrower.name?.[0]}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-0.5">
              <h1 className="text-base font-extrabold text-primary truncate">{borrower.name}</h1>
              <StatusBadge status={borrower.status} />
            </div>
            <div className="text-xs text-muted flex flex-wrap gap-x-3 gap-y-0.5">
              <span>📞 {borrower.phone}</span>
              <span>📍 {borrower.address}</span>
              {borrower.occupation && <span>💼 {borrower.occupation}</span>}
              {borrower.age && <span>🎂 {borrower.age}y</span>}
            </div>
          </div>
        </div>
        {/* Action buttons — mobile: grid, desktop: distinct styled row */}
        <div className="pt-2 border-t border-[var(--border)]">
          {/* Mobile (< sm): compact equal grid */}
          <div className="grid grid-cols-3 gap-2 sm:hidden">
            <button className="btn-primary text-xs justify-center py-2.5" onClick={openAddPayment}>
              💳 Payment
            </button>
            <button className="btn-secondary text-xs justify-center py-2.5" onClick={() => setPenModal(true)}>
              ⚠️ Penalty
            </button>
            {borrower.status !== "completed" ? (
              <button className="btn-secondary text-xs justify-center py-2.5" onClick={markCompleted}>
                ✅ Done
              </button>
            ) : <div />}
          </div>

          {/* Desktop (≥ sm): distinct premium buttons — fill full width */}
          <div className="hidden sm:flex items-center gap-2.5">
            {/* Payment — primary blue */}
            <button
              onClick={openAddPayment}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-white transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-500/25 active:translate-y-0"
              style={{ background: "linear-gradient(135deg, #3b82f6, #2563eb)" }}
            >
              <span>💳</span>
              Record Payment
            </button>

            {/* Penalty — amber */}
            <button
              onClick={() => setPenModal(true)}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-amber-500/20 active:translate-y-0"
              style={{
                background: "rgba(245,158,11,0.12)",
                border: "1px solid rgba(245,158,11,0.35)",
                color: "#f59e0b",
              }}
            >
              <span>⚠️</span>
              Add Penalty
            </button>

            {/* Mark Done — green */}
            {borrower.status !== "completed" && (
              <button
                onClick={markCompleted}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-emerald-500/20 active:translate-y-0"
                style={{
                  background: "rgba(16,185,129,0.10)",
                  border: "1px solid rgba(16,185,129,0.30)",
                  color: "#10b981",
                }}
              >
                <span>✅</span>
                Mark Completed
              </button>
            )}
          </div>
        </div>
        {borrower.loanType === "compound" && unpaidPartial > 0 && (
          <button
            className="w-full btn-secondary text-xs justify-center py-2"
            onClick={() => accrueInterest(borrower.id)}
          >
            📈 Add ₹{unpaidPartial.toLocaleString()} to Principal
          </button>
        )}
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-5">
          {/* Loan summary */}
          <div className="card space-y-4">
            <h2 className="font-bold text-sm text-primary">Loan Summary</h2>
            {/* Hero stats — Principal & Interest Due big */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-amber-500/10 border border-amber-500/25 rounded-xl p-4">
                <div className="text-[10px] font-bold text-amber-400/70 uppercase tracking-wide mb-1.5">Principal Owed</div>
                <div className="text-2xl font-extrabold text-amber-400">₹{(borrower.remaining||0).toLocaleString()}</div>
              </div>
              <div className="bg-purple-500/10 border border-purple-500/25 rounded-xl p-4">
                <div className="text-[10px] font-bold text-purple-400/70 uppercase tracking-wide mb-1.5">Interest Due</div>
                <div className="text-2xl font-extrabold text-purple-300">₹{interestDue.toLocaleString()}</div>
                <div className="text-[9px] text-purple-400/50 mt-0.5">per {periodLabel(borrower.payFreq)}</div>
              </div>
            </div>
            {/* Secondary stats */}
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-[var(--bg-surface)] rounded-xl p-2.5 overflow-hidden">
                <div className="text-[9px] font-bold text-muted uppercase tracking-wide mb-1 truncate">Interest Paid ({periodLabel(borrower.payFreq)})</div>
                <div className="text-sm font-extrabold text-emerald-400">₹{interestPaidMonth.toLocaleString()}</div>
              </div>
              <div className="bg-[var(--bg-surface)] rounded-xl p-2.5 overflow-hidden">
                <div className="text-[9px] font-bold text-muted uppercase tracking-wide mb-1 truncate">Unpaid Partial</div>
                <div className={`text-sm font-extrabold ${unpaidPartial > 0 ? "text-red-400" : "text-emerald-400"}`}>₹{unpaidPartial.toLocaleString()}</div>
              </div>
            </div>
            {/* Advance credit banner */}
            {advanceCredit > 0 && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
                <span className="text-emerald-400 text-sm">💳</span>
                <div className="flex-1">
                  <span className="text-xs font-bold text-emerald-400">₹{advanceCredit.toLocaleString()} advance credit available</span>
                  <span className="text-[10px] text-muted ml-2">— auto-applies to next interest due</span>
                </div>
              </div>
            )}
            <ProgressBar pct={pct} color={
              borrower.status === "overdue" ? "#ef4444" : 
              pct === 100 ? "#10b981" :
              pct > 50 ? "#3b82f6" : 
              "#f59e0b"
            } height={8} />
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              {[
                { l: "Loan type", v: getLoanTypeLabel(borrower.loanType) },
                { l: "Original loan", v: `₹${(borrower.loanAmount||0).toLocaleString()}` },
                { l: borrower.loanType === "emi" ? "EMI" : "Rate", v: borrower.loanType === "emi" ? `₹${(borrower.emiAmount||0).toLocaleString()}` : interest },
                { l: "Frequency", v: borrower.payFreq || "Monthly" },
                { l: "Start Date", v: borrower.startDate || "—" },
                { l: "Due Date", v: borrower.dueDate || "—" },
                ].map(({ l, v }) => (
                <div key={l} className="bg-[var(--bg-surface)] rounded-lg p-2.5">
                  <div className="text-[10px] text-muted font-semibold uppercase tracking-wide">{l}</div>
                  <div className="text-primary font-bold mt-0.5">{v}</div>
                </div>
              ))}
            </div>
            {unpaidPartial > 0 && (
              <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/25 text-sm text-purple-300">
                ⚡ <strong>Partial interest:</strong> ₹{interestPaidMonth.toLocaleString()} paid of ₹{interestDue.toLocaleString()} due —
                <strong> ₹{unpaidPartial.toLocaleString()} still unpaid</strong> this month.
                {borrower.loanType === "compound" && (
                  <span className="block text-xs mt-1 text-amber-300/90">
                    Use &quot;Add to Principal&quot; to roll unpaid interest into the loan amount.
                  </span>
                )}
              </div>
            )}
            {borrower.loanType === "compound" && (
              <div className="p-3 bg-amber-500/8 border border-amber-500/20 rounded-xl text-xs text-amber-200/90">
                Compound loan: unpaid monthly interest increases <strong>principal</strong> (not a separate fee).
                Current principal includes any capitalized interest.
              </div>
            )}
            {borrower.notes && (
              <div className="p-3 bg-[var(--bg-surface)] rounded-xl text-sm text-muted">
                📝 {borrower.notes}
              </div>
            )}
          </div>

          {/* Payment history */}
          <div className="card">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-bold text-sm text-primary">Payment History ({payments.length})</h2>
              <button className="btn-primary text-xs" onClick={openAddPayment}>+ Add</button>
            </div>
            {payments.length === 0 ? (
              <div className="text-center py-8 text-muted text-sm">No payments recorded yet.</div>
            ) : (
              <div className="space-y-0">
                {payments.map((p) => {
                  const split = getPaymentSplit(p);
                  const isInterest = split.interest > 0 && split.principal === 0;
                  const isAccrual = p.type === "Interest Accrual" || p.type === "Interest Capitalized";
                  const cycleInfo  = inferPaymentCycleInfo(p, borrower);
                  const cycleLabel = cycleInfo.cycleLabel;
                  const lateDays   = cycleInfo.lateDays;
                  return (
                  <div key={p.id} className="flex items-center gap-2 py-3 border-b border-[var(--border)] last:border-0 group">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center text-sm flex-shrink-0 ${
                      isAccrual ? "bg-amber-500/15 text-amber-400" : isInterest ? "bg-purple-500/15 text-purple-400" : "bg-emerald-500/15 text-emerald-400"
                    }`}>
                      {isAccrual ? "📈" : isInterest ? "💜" : "💚"}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1 flex-wrap">
                        <span className="text-xs font-semibold text-primary truncate">{p.type || p.allocation}</span>
                        {cycleLabel && (
                          <span className="px-1 py-0.5 rounded text-[8px] font-bold bg-blue-500/15 text-blue-300 shrink-0">
                            {cycleLabel}
                          </span>
                        )}
                        <LateBadge lateDays={lateDays} />
                      </div>
                      <div className="text-[10px] text-muted truncate">{paymentSummary(p)}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className={`text-xs font-bold ${isAccrual ? "text-amber-400" : isInterest ? "text-purple-400" : "text-emerald-400"}`}>
                        {isAccrual ? "↑" : "+"}₹{(p.amount||0).toLocaleString()}
                      </div>
                      <div className="text-[10px] text-muted">{p.date}</div>
                    </div>
                    {!isAccrual && (
                      <div className="flex flex-col sm:flex-row gap-1 shrink-0">
                        <button
                          type="button"
                          className="w-7 h-7 flex items-center justify-center rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-xs text-muted hover:text-primary transition-colors"
                          onClick={() => openEditPayment(p)}
                          title="Edit payment"
                        >
                          ✏️
                        </button>
                        <button
                          type="button"
                          className="w-7 h-7 flex items-center justify-center rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-xs text-red-400 hover:text-red-300 transition-colors"
                          onClick={() => deletePayment(borrower.id, p.id)}
                          title="Delete payment"
                        >
                          🗑️
                        </button>
                      </div>
                    )}
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right column */}
        <div className="space-y-5">
          {/* Penalties */}
          <div className="card">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-bold text-sm text-primary">Penalties ({penalties.length})</h2>
              <button className="btn-secondary text-xs" onClick={openAddPenalty}>+ Add</button>
            </div>
            {penalties.length === 0 ? (
              <div className="text-center py-6 text-muted text-xs">✅ No penalties</div>
            ) : (
              penalties.map((p) => (
                <div key={`penalty-${p.id}`} className="flex items-center justify-between py-2.5 px-2 border-b border-[var(--border)] last:border-0 group hover:bg-[var(--bg-surface)] rounded transition-colors">
                  <div>
                    <div className="text-sm font-bold text-red-400">₹{(p.amount||0).toLocaleString()}</div>
                    <div className="text-xs text-muted">{p.reason}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="text-xs text-muted">{p.date}</div>
                    <button
                      className="btn-secondary text-[10px] px-1.5 py-1 opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={() => openEditPenalty(p)}
                      title="Edit penalty"
                    >
                      ✏️
                    </button>
                    <button
                      className="btn-secondary text-[10px] px-1.5 py-1 opacity-0 group-hover:opacity-100 transition-opacity text-red-400 hover:text-red-500"
                      onClick={() => removePenalty(borrower.id, p.id)}
                      title="Delete penalty"
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>


          {/* Timeline */}
          <div className="card">
            <h2 className="font-bold text-sm text-primary mb-4">Activity Timeline</h2>
            <div className="space-y-0">
              {[...payments.map(p => ({...p, kind:"pay"})), ...penalties.map(p => ({...p, kind:"pen"}))]
                .sort((a,b) => (getPaymentDate(b)?.getTime()||0) - (getPaymentDate(a)?.getTime()||0))
                .slice(0, 8)
                .map((item, i) => (
                  <div key={`${item.kind}-${item.id}`} className="flex gap-3 relative pb-4 last:pb-0">
                    {i < 7 && <div className="absolute left-[15px] top-8 bottom-0 w-px bg-[var(--border)]" />}
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm flex-shrink-0 z-10 ${
                      item.kind === "pay" ? "bg-emerald-500/15 text-emerald-400" : "bg-red-500/15 text-red-400"
                    }`}>
                      {item.kind === "pay" ? "💚" : "⚠️"}
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-primary">
                        {item.kind === "pay" ? item.type : item.reason}
                      </div>
                      <div className={`text-xs font-bold ${item.kind === "pay" ? "text-emerald-400" : "text-red-400"}`}>
                        {item.kind === "pay" ? "+" : "-"}₹{(item.amount||0).toLocaleString()}
                      </div>
                      <div className="text-[10px] text-muted">{item.date}</div>
                    </div>
                  </div>
                ))}
              {/* Loan start */}
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-blue-500/15 text-blue-400 flex items-center justify-center text-sm flex-shrink-0">
                  🏦
                </div>
                <div>
                  <div className="text-xs font-semibold text-primary">Loan Disbursed</div>
                  <div className="text-xs font-bold text-blue-400">₹{(borrower.loanAmount||0).toLocaleString()}</div>
                  <div className="text-[10px] text-muted">{borrower.startDate}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── PAYMENT MODAL ─────────────────────────────────── */}
      {payModal && (
        <Modal title={editingPaymentId ? "Edit Payment" : "Record Payment"} onClose={closePayModal} footer={
          <>
            <button className="btn-secondary" onClick={closePayModal}>Cancel</button>
            <button className="btn-primary" onClick={handlePaymentSave} disabled={saving}>
              {saving ? "Saving..." : editingPaymentId ? "Save Changes" : "Record Payment"}
            </button>
          </>
        }>
          <div className="space-y-4">
            <div className="p-3 bg-[var(--bg-surface)] rounded-xl text-sm text-secondary">
              📊 <strong className="text-primary">{borrower.name}</strong> · {getLoanTypeLabel(borrower.loanType)}
              <br />
              Principal: <strong className="text-amber-400">₹{(borrower.remaining||0).toLocaleString()}</strong>
              <> · Due: <strong className="text-purple-300">₹{interestDue.toLocaleString()}</strong></>
              <> · Unpaid partial: <strong className="text-red-400">₹{unpaidPartial.toLocaleString()}</strong></>
              {borrower.loanType === "emi" && borrower.emiAmount > 0 && (
                <> · EMI: <strong className="text-blue-400">₹{borrower.emiAmount.toLocaleString()}</strong></>
              )}
            </div>

            {/* ── Cycle selectors ────────────────────────────────────── */}
            <div className="p-3 bg-blue-500/8 border border-blue-500/20 rounded-xl">
              <div className="text-xs font-bold text-blue-300 mb-2">📅 Interest Cycle — which month does this payment cover?</div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Cycle Month</label>
                  <select
                    className="input-field cursor-pointer"
                    value={payForm.cycleMonth}
                    onChange={(e) => setPayForm({ ...payForm, cycleMonth: Number(e.target.value) })}
                  >
                    {CYCLE_MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Cycle Year</label>
                  <select
                    className="input-field cursor-pointer"
                    value={payForm.cycleYear}
                    onChange={(e) => setPayForm({ ...payForm, cycleYear: Number(e.target.value) })}
                  >
                    {[new Date().getFullYear() - 1, new Date().getFullYear(), new Date().getFullYear() + 1].map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>
              </div>
              {payForm.dueDate && (
                <div className="mt-2 text-xs text-blue-300">
                  Interest due date: <strong>{payForm.dueDate}</strong>
                  {payForm.date && payForm.dueDate && payForm.date > payForm.dueDate && (
                    <span className="ml-2 text-red-400 font-bold">
                      ⚠ Late by {Math.floor((new Date(payForm.date) - new Date(payForm.dueDate)) / 86400000)} day(s)
                    </span>
                  )}
                </div>
              )}
            </div>

            <PaymentAllocationPicker
              allocation={payForm.allocation}
              onAllocationChange={(allocation) => {
                const next = { ...payForm, allocation };
                if (allocation === "interest") next.amount = interestDue || payForm.amount;
                if (allocation === "principal") next.amount = borrower.emiAmount || payForm.amount;
                setPayForm(next);
              }}
              amount={payForm.amount}
              onAmountChange={(v) => setPayForm({ ...payForm, amount: v })}
              principalPortion={payForm.principalPortion}
              onPrincipalPortionChange={(v) => setPayForm({ ...payForm, principalPortion: v })}
              interestPortion={payForm.interestPortion}
              onInterestPortionChange={(v) => setPayForm({ ...payForm, interestPortion: v })}
              interestDue={interestDue}
              emiAmount={borrower.emiAmount}
              loanType={borrower.loanType}
            />
            {payForm.allocation === "interest" && Number(payForm.amount) > 0 && Number(payForm.amount) < interestDue && (
              <p className="text-xs text-amber-400 p-2 bg-amber-500/10 rounded-lg">
                Partial payment: ₹{(interestDue - Number(payForm.amount)).toLocaleString()} will remain unpaid this month.
              </p>
            )}
            <FormInput label="Payment Date (actual date paid)" type="date" value={payForm.date} onChange={e=>setPayForm({...payForm,date:e.target.value})} />
            <FormInput label="Note (optional)" placeholder="Any notes..." value={payForm.note} onChange={e=>setPayForm({...payForm,note:e.target.value})} />
          </div>
        </Modal>
      )}

      {/* ── PENALTY MODAL ─────────────────────────────────── */}
      {penModal && (
        <Modal title={editingPenaltyId ? "Edit Penalty" : "Add Penalty"} onClose={closePenModal} footer={
          <>
            <button className="btn-secondary" onClick={closePenModal}>Cancel</button>
            <button className="btn-primary" onClick={handlePenalty} disabled={saving}>
              {saving ? "Saving..." : editingPenaltyId ? "Update Penalty" : "Add Penalty"}
            </button>
          </>
        }>
          <div className="space-y-4">
            <FormSelect label="Penalty Type" value={penForm.type} onChange={e=>setPenForm({...penForm,type:e.target.value})}>
              <option value="fixed">Fixed Amount (₹)</option>
              {borrower.loanType === "emi" && borrower.emiAmount > 0 && (
                <option value="percent">Percentage of EMI (%)</option>
              )}
            </FormSelect>
            <FormInput label="Value" type="number" step="0.1" placeholder="Amount or %" value={penForm.value} onChange={e=>setPenForm({...penForm,value:e.target.value})} />
            {penForm.type === "percent" && penForm.value && (
              <div className="p-3 bg-[var(--bg-surface)] rounded-xl text-sm text-secondary">
                Calculated penalty: <strong className="text-red-400">
                  ₹{Math.round((borrower.emiAmount||0) * Number(penForm.value) / 100).toLocaleString()}
                </strong>
              </div>
            )}
            <FormInput label="Date" type="date" value={penForm.date} onChange={e=>setPenForm({...penForm,date:e.target.value})} />
            <FormInput label="Reason" placeholder="e.g. 2 months late payment" value={penForm.reason} onChange={e=>setPenForm({...penForm,reason:e.target.value})} />
          </div>
        </Modal>
      )}
    </div>
  );
};

export default BorrowerDetailPage;
