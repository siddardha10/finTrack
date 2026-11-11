import { useState } from "react";
import { useApp } from "../context/AppContext";
import { Modal, FormInput, PaymentAllocationPicker, StatCard } from "../components/ui";
import {
  getPaymentDate, calcMonthlyInterest, generateBillingCycles,
  getCycleStatus, getCycleAmountDue, getPaymentSplit, computeCyclePaymentStatus, inferPaymentLateDays,
} from "../utils/helpers";
import { buildPaymentPayload, defaultPaymentForm } from "../utils/loanCalculations";
import { useNavigate } from "react-router-dom";

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

const formatLocalDateInput = (date) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const formatDueStr = (dueDate) =>
  `${String(dueDate.getDate()).padStart(2, '0')}/${String(dueDate.getMonth() + 1).padStart(2, '0')}/${dueDate.getFullYear()}`;

const getDaysUntil = (dueDate) => {
  const today = new Date();
  const msDay = 24 * 60 * 60 * 1000;
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const dueStart = new Date(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate()).getTime();
  return Math.floor((dueStart - todayStart) / msDay);
};

/** Render the rich cycle status string as a styled badge */
const CycleStatusBadge = ({ statusText }) => {
  if (!statusText) return null;
  const s = statusText.toLowerCase();

  if (s.startsWith("paid") && s.includes("late"))
    return <span className="badge-pending" style={{ color: "#f59e0b" }}>⚠ {statusText}</span>;
  if (s === "paid")
    return <span className="badge-active">✓ Paid</span>;
  if (s.startsWith("partial") && s.includes("late"))
    return <span className="badge-pending" style={{ color: "#f97316" }}>⚡ {statusText}</span>;
  if (s === "partial")
    return <span className="badge-pending">⚡ Partial</span>;
  if (s === "upcoming")
    return <span className="badge-pending">Upcoming</span>;
  if (s === "due tomorrow")
    return <span className="badge-pending">Due Tomorrow</span>;
  if (s === "due today")
    return <span className="badge-pending">✕ Due Today</span>;
  // Overdue
  return <span className="badge-overdue">✕ Overdue</span>;
};

const MonthlyPage = () => {
  const { borrowers, recordPayment, exportReportPdf } = useApp();
  const navigate = useNavigate();
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth());
  const [year, setYear] = useState(now.getFullYear());
  const [payBorrower, setPayBorrower] = useState(null);
  const [payForm, setPayForm] = useState(null);
  const [paySaving, setPaySaving] = useState(false);

  const monthLabel = Number.isInteger(month) && month >= 0 && month < 12 ? MONTHS[month] : "—";

  const prevMonth = () => {
    setMonth((m) => {
      const current = Number.isInteger(m) ? Number(m) : now.getMonth();
      if (current === 0) { setYear((y) => y - 1); return 11; }
      return current - 1;
    });
  };

  const nextMonth = () => {
    setMonth((m) => {
      const current = Number.isInteger(m) ? Number(m) : now.getMonth();
      if (current === 11) { setYear((y) => y + 1); return 0; }
      return current + 1;
    });
  };

  const monthEnd = new Date(year, month + 1, 0, 23, 59, 59, 999);

  const getMonthCycles = (borrower, upToDate) =>
    generateBillingCycles(borrower, upToDate)
      .filter((cycle) => cycle.dueDate.getMonth() === month && cycle.dueDate.getFullYear() === year)
      .filter((cycle) => {
        if (borrower.status !== "completed") return true;
        return getCycleStatus(cycle, borrower.payments || [], borrower).paid > 0;
      });

  const monthRows = borrowers.flatMap((b) => {
    return getMonthCycles(b, monthEnd)
      .map((c) => {
        const expectedAmt = getCycleAmountDue(b, c, c.prevDue || new Date(0));
        const { paid, lateDays: storedLateDays } = getCycleStatus(c, b.payments || [], b);
        // Infer late days for legacy payments that matched this cycle by date
        const lateDays = storedLateDays > 0 ? storedLateDays : (() => {
          const matching = (b.payments || []).find(p => {
            if (p.allocation === 'capitalize' || p.type === 'Interest Capitalized') return false;
            if (p.cycleMonth !== undefined && p.cycleMonth !== null) return false; // new payment, already handled
            const d = getPaymentDate(p);
            return d && d.getMonth() === c.dueDate.getMonth() && d.getFullYear() === c.dueDate.getFullYear();
          });
          return matching ? inferPaymentLateDays(matching, b) : 0;
        })();
        const daysUntil = getDaysUntil(c.dueDate);
        const statusText = computeCyclePaymentStatus(c, b.payments || [], b, daysUntil);
        return { b, c, expectedAmt, paid, lateDays, daysUntil, dueStr: formatDueStr(c.dueDate), statusText };
      });
  });

  const expected = monthRows.reduce((s, r) => s + r.expectedAmt, 0);

  // ── Collected: cap each borrower's contribution at their expected amount ──
  const collected = borrowers.reduce((total, b) => {
    const bCycles = getMonthCycles(b, monthEnd);

    let bCollected = 0;
    for (const cycle of bCycles) {
      const expectedAmt = getCycleAmountDue(b, cycle, cycle.prevDue || new Date(0));
      const { paid } = getCycleStatus(cycle, b.payments || [], b);
      // Cap at expected so overpayment doesn't inflate collected
      bCollected += Math.min(paid, expectedAmt);
    }
    // Also add auto-applied advance credit (stored on borrower)
    const credit = b.advanceCredit ?? 0;
    const bExpected = bCycles.reduce((s, c) => s + getCycleAmountDue(b, c, c.prevDue || new Date(0)), 0);
    if (credit > 0 && bCollected < bExpected) {
      bCollected = Math.min(bCollected + credit, bExpected);
    }
    return total + bCollected;
  }, 0);

  const pending = Math.max(0, expected - collected);
  const rate = expected ? Math.min(100, Math.round(collected / expected * 100)) : 0;

  const openPayModal = (borrower, cycle) => {
    setPayBorrower(borrower);
    const dueDate = cycle?.dueDate
      ? (typeof cycle.dueDate === "string" ? cycle.dueDate : formatLocalDateInput(cycle.dueDate))
      : null;
    const form = defaultPaymentForm(
      borrower,
      cycle?.dueDate ? cycle.dueDate.getMonth() : month,
      cycle?.dueDate ? cycle.dueDate.getFullYear() : year,
      dueDate,
    );
    // Default payment date to today (not the due date)
    form.date = formatLocalDateInput(new Date());
    setPayForm(form);
  };

  const closePayModal = () => {
    setPayBorrower(null);
    setPayForm(null);
    setPaySaving(false);
  };

  const handlePaySave = async () => {
    if (!payBorrower || !payForm) return;
    setPaySaving(true);
    const ok = await recordPayment(payBorrower.id, buildPaymentPayload(payForm, payBorrower));
    setPaySaving(false);
    if (ok) closePayModal();
  };

  const interestDue = (borrower) =>
    borrower.interestDueThisPeriod ?? (borrower.interestType === "fixed" ? Number(borrower.interestValue) || 0 : calcMonthlyInterest(borrower));

  return (
    <div className="page-fade space-y-5">
      {/* How-to-use info box */}
      <div
        className="flex items-start gap-3 px-4 py-3 rounded-xl border text-xs"
        style={{ background: "rgba(59,130,246,0.06)", borderColor: "rgba(59,130,246,0.2)" }}
      >
        <span className="text-lg shrink-0">💡</span>
        <div className="text-secondary leading-relaxed">
          <strong className="text-blue-400">How to use this page:</strong> Check who is due this month,
          collect payment from them in person or through your method, then tap{" "}
          <strong className="text-primary">+ Pay</strong> to record it here.
          The app does not send or receive any money.
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button className="btn-secondary px-3" onClick={prevMonth}>◀</button>
          <span className="font-bold text-base text-primary min-w-[160px] text-center">{monthLabel} {year}</span>
          <button className="btn-secondary px-3" onClick={nextMonth}>▶</button>
        </div>
        <button className="btn-secondary text-xs" onClick={exportReportPdf}>📥 Export Report</button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Expected" value={`₹${expected.toLocaleString()}`} icon="📊" color="blue" />
        <StatCard label="Collected" value={`₹${collected.toLocaleString()}`} icon="✅" color="emerald" />
        <StatCard label="Pending" value={`₹${pending.toLocaleString()}`} icon="⏳" color="amber" />
        <StatCard label="Collection Rate" value={`${rate}%`} icon="📈" color={rate >= 80 ? "emerald" : "red"} />
      </div>

      <div className="card">
        <h2 className="font-bold text-sm text-primary mb-1">Borrower-wise Status</h2>
        <p className="text-xs text-muted mb-4">{MONTHS[month]} {year}</p>

        {/* ── Mobile cards ── */}
        <div className="space-y-3 sm:hidden">
          {monthRows.map(({ b, c, expectedAmt, paid, lateDays, dueStr, statusText }, idx) => (
            <div key={`${b.id}-m-${idx}`} className="p-3 bg-[var(--bg-surface)] rounded-lg" onClick={() => navigate(`/borrowers/${b.id}`)}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg flex items-center justify-center text-sm font-bold" style={{ background: b.color + '22', color: b.color }}>{b.name?.[0]}</div>
                  <div>
                    <div className="text-sm font-semibold text-primary">{b.name}</div>
                    <div className="text-xs text-muted">{b.phone}{b.status === "completed" ? " · Completed" : ""}</div>
                  </div>
                </div>
                <div className="text-xs font-bold">₹{expectedAmt.toLocaleString()}</div>
              </div>
              <div className="mt-2 flex items-center justify-between">
                <div className="text-[10px] text-muted">
                  Due: <span className="font-semibold text-primary">{dueStr}</span>
                  {paid > 0 && <span className="ml-2 text-emerald-400">· Paid ₹{paid.toLocaleString()}</span>}
                </div>
                <CycleStatusBadge statusText={statusText} />
              </div>
              {b.status !== "completed" && (
                <div className="mt-3 text-right">
                  <button className="btn-primary text-sm px-3 py-1" onClick={(e) => { e.stopPropagation(); openPayModal(b, c); }}>+ Pay</button>
                </div>
              )}
            </div>
          ))}
          {borrowers.length === 0 && <div className="text-center text-muted py-6">No borrowers</div>}
          {borrowers.length > 0 && monthRows.length === 0 && <div className="text-center text-muted py-6">No billing cycles this month</div>}
        </div>

        {/* ── Desktop table ── */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>{["Borrower", "Expected", "Paid", "Interest Due On", "Late Days", "Status", "Action"].map((h) => (
                <th key={h} className="table-header">{h}</th>
              ))}</tr>
            </thead>
            <tbody>
              {monthRows.map(({ b, c, expectedAmt, paid, lateDays, dueStr, statusText }, idx) => (
                <tr key={`${b.id}-${idx}`} className="hover:bg-[var(--bg-surface)] transition-colors">
                  <td className="table-cell">
                    <div className="flex items-center gap-2 cursor-pointer" onClick={() => navigate(`/borrowers/${b.id}`)}>
                      <div className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold" style={{ background: b.color + '22', color: b.color }}>{b.name?.[0]}</div>
                      <div>
                        <div className="text-primary font-semibold text-xs">{b.name}</div>
                        <div className="text-muted text-[10px]">{b.phone}{b.status === "completed" ? " · Completed" : ""}</div>
                      </div>
                    </div>
                  </td>
                  <td className="table-cell font-bold">₹{expectedAmt.toLocaleString()}</td>
                  <td className={`table-cell font-bold ${paid > 0 ? "text-emerald-400" : ""}`}>₹{Math.min(paid, expectedAmt).toLocaleString()}</td>
                  <td className="table-cell text-blue-400 font-semibold text-xs">{dueStr}</td>
                  <td className="table-cell text-xs">
                    {lateDays > 0
                      ? <span className="text-red-400 font-bold">{lateDays}d late</span>
                      : <span className="text-muted">—</span>}
                  </td>
                  <td className="table-cell">
                    <CycleStatusBadge statusText={statusText} />
                    {(b.advanceCredit ?? 0) > 0 && (
                      <div className="text-[9px] text-emerald-400 font-bold mt-0.5">₹{b.advanceCredit.toLocaleString()} credit</div>
                    )}
                  </td>
                  <td className="table-cell">
                    {b.status !== "completed" && (
                      <button className="btn-primary text-[10px] px-2 py-1" onClick={() => openPayModal(b, c)}>+ Pay</button>
                    )}
                  </td>
                </tr>
              ))}
              {borrowers.length > 0 && monthRows.length === 0 && (
                <tr><td colSpan={7} className="text-center py-8 text-muted text-sm">No billing cycles this month</td></tr>
              )}
              {borrowers.length === 0 && (
                <tr><td colSpan={7} className="text-center py-8 text-muted text-sm">No borrowers</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {payBorrower && payForm && (
        <Modal
          title={`Record Payment for ${payBorrower.name}`}
          onClose={closePayModal}
          footer={
            <>
              <button className="btn-secondary" onClick={closePayModal}>Cancel</button>
              <button className="btn-primary" onClick={handlePaySave} disabled={paySaving}>
                {paySaving ? "Saving..." : "Record Payment"}
              </button>
            </>
          }
        >
          <div className="space-y-4">
            <div className="p-3 bg-[var(--bg-surface)] rounded-xl text-sm text-secondary">
              📊 <strong className="text-primary">{payBorrower.name}</strong>
              <br />
              Principal owed: <strong className="text-amber-400">₹{(payBorrower.remaining || 0).toLocaleString()}</strong>
              <br />
              Due this period: <strong className="text-purple-300">₹{interestDue(payBorrower).toLocaleString()}</strong>
              {payForm.dueDate && (
                <><br />Interest due date: <strong className="text-blue-300">{payForm.dueDate}</strong></>
              )}
              {payBorrower.emiAmount > 0 && (
                <><br />EMI amount: <strong className="text-blue-400">₹{payBorrower.emiAmount.toLocaleString()}</strong></>
              )}
            </div>

            {/* Cycle selectors */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Interest Cycle Month</label>
                <select
                  className="input-field cursor-pointer"
                  value={payForm.cycleMonth}
                  onChange={(e) => setPayForm({ ...payForm, cycleMonth: Number(e.target.value) })}
                >
                  {["January","February","March","April","May","June","July","August","September","October","November","December"].map((m, i) => (
                    <option key={m} value={i}>{m}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Cycle Year</label>
                <select
                  className="input-field cursor-pointer"
                  value={payForm.cycleYear}
                  onChange={(e) => setPayForm({ ...payForm, cycleYear: Number(e.target.value) })}
                >
                  {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>
            </div>

            <PaymentAllocationPicker
              allocation={payForm.allocation}
              onAllocationChange={(allocation) => {
                const next = { ...payForm, allocation };
                const interestAmt = interestDue(payBorrower);
                if (allocation === "interest") next.amount = interestAmt || payForm.amount;
                if (allocation === "principal") next.amount = payBorrower.emiAmount || payForm.amount;
                setPayForm(next);
              }}
              amount={payForm.amount}
              onAmountChange={(v) => setPayForm({ ...payForm, amount: v })}
              principalPortion={payForm.principalPortion}
              onPrincipalPortionChange={(v) => setPayForm({ ...payForm, principalPortion: v })}
              interestPortion={payForm.interestPortion}
              onInterestPortionChange={(v) => setPayForm({ ...payForm, interestPortion: v })}
              interestDue={interestDue(payBorrower)}
              emiAmount={payBorrower.emiAmount}
              loanType={payBorrower.loanType}
            />
            <FormInput label="Payment Date (actual date paid)" type="date" value={payForm.date} onChange={(e) => setPayForm({ ...payForm, date: e.target.value })} />
            <FormInput label="Note (optional)" placeholder="Any notes..." value={payForm.note} onChange={(e) => setPayForm({ ...payForm, note: e.target.value })} />
          </div>
        </Modal>
      )}
    </div>
  );
};

export default MonthlyPage;
