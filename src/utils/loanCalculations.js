/**
 * Loan math for simple, compound, and EMI borrowers.
 */

const parseDateStr = (s) => {
  if (!s) return null;
  const parts = s.split('-');
  if (parts.length !== 3) return null;
  return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
};

const isValidDate = (d) => d instanceof Date && !Number.isNaN(d.getTime());

const formatLocalDateInput = (date = new Date()) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const getPaymentDate = (payment) => {
  if (!payment) return null;
  let date = null;

  if (payment.date) {
    if (typeof payment.date === 'string') {
      date = parseDateStr(payment.date);
    } else if (payment.date?.toDate) {
      date = payment.date.toDate();
    } else {
      date = new Date(payment.date);
    }
  } else if (payment.createdAt?.toDate) {
    date = payment.createdAt.toDate();
  } else if (payment.createdAt?.seconds) {
    date = new Date(payment.createdAt.seconds * 1000);
  }

  return isValidDate(date) ? date : null;
};

export const LOAN_TYPES = [
  { id: "simple", label: "Simple Interest", desc: "Interest on principal only", icon: "📐" },
  { id: "compound", label: "Compound Interest", desc: "Unpaid interest adds to principal monthly", icon: "📈" },
  { id: "emi", label: "EMI Loan", desc: "Fixed installment (principal + interest)", icon: "🏦" },
];

export const periodKey = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

/** Interest due for the current period (on principal only for compound).
 *  The interestValue is treated as a per-cycle rate — e.g. 1% weekly means
 *  1% of principal every week, regardless of how many weeks are in a month.
 */
export const calcInterestDue = (borrower) => {
  if (!borrower) return 0;

  if (borrower.loanType === "emi" && borrower.emiAmount > 0) {
    return borrower.emiAmount;
  }

  if (borrower.interestType === "fixed") {
    return borrower.interestValue || 0;
  }

  const principal = borrower.remaining ?? borrower.loanAmount ?? 0;
  const rate = (borrower.interestValue || 0) / 100; // per-cycle rate
  return Math.round(principal * rate);
};

export const calcMonthlyInterest = calcInterestDue;

export const calculateEmi = (principal, monthlyRateOrAmount, tenureMonths, interestType = "percent") => {
  const p = Number(principal) || 0;
  const n = Number(tenureMonths) || 0;
  if (!p || !n) return 0;

  if (interestType === "fixed") {
    const fixedInterest = Number(monthlyRateOrAmount) || 0;
    return Math.round(p / n + fixedInterest);
  }

  const r = (Number(monthlyRateOrAmount) || 0) / 100;
  if (r === 0) return Math.round(p / n);
  const factor = Math.pow(1 + r, n);
  return Math.round((p * r * factor) / (factor - 1));
};

export const getPaymentSplit = (payment) => {
  if (payment.principalAmount != null || payment.interestAmount != null) {
    return {
      principal: Number(payment.principalAmount) || 0,
      interest: Number(payment.interestAmount) || 0,
    };
  }

  const amount = Number(payment.amount) || 0;
  const allocation = payment.allocation;

  if (payment.type === "Full Settlement") {
    return { principal: Infinity, interest: 0, fullSettlement: true };
  }
  if (allocation === "capitalize") {
    return { principal: 0, interest: 0, capitalize: true };
  }
  if (allocation === "interest" || payment.type === "Interest Only") {
    return { principal: 0, interest: amount };
  }
  if (allocation === "principal") {
    return { principal: amount, interest: 0 };
  }

  const principalTypes = ["EMI", "Partial Payment", "Partial", "Advance Payment", "Advance", "EMI + Penalty", "EMI+Penalty", "Principal"];
  if (principalTypes.includes(payment.type)) {
    return { principal: amount, interest: 0 };
  }
  if (payment.type === "Interest Only") {
    return { principal: 0, interest: amount };
  }

  return { principal: amount, interest: 0 };
};

export const getLoanTypeLabel = (loanType) =>
  LOAN_TYPES.find((t) => t.id === loanType)?.label || "Simple Interest";

export const reducesPrincipal = (payment) =>
  getPaymentSplit(payment).principal > 0 || payment.type === "Full Settlement";

/** Total interest collected from payment list. */
export const sumInterestCollected = (payments) =>
  (payments || []).reduce((s, p) => {
    if (p.allocation === "capitalize" || p.type === "Interest Accrual" || p.type === "Interest Capitalized") {
      return s;
    }
    return s + (getPaymentSplit(p).interest || 0);
  }, 0);

/** Interest paid for a given cycle (month 0-indexed, year).                 *
 *  Prefers cycleMonth/cycleYear fields on the payment; falls back to         *
 *  payment-date matching so existing (legacy) records continue to work.      */
export const getInterestPaidInPeriod = (payments, year, month) =>
  (payments || []).reduce((s, p) => {
    if (p.allocation === "capitalize" || p.type === "Interest Capitalized") return s;
    // Cycle-aware (new records)
    if (p.cycleMonth !== undefined && p.cycleYear !== undefined) {
      if (p.cycleYear !== year || p.cycleMonth !== month) return s;
      return s + getPaymentSplit(p).interest;
    }
    // Legacy fallback: use payment date
    const d = getPaymentDate(p);
    if (!d || d.getFullYear() !== year || d.getMonth() !== month) return s;
    return s + getPaymentSplit(p).interest;
  }, 0);

/** Unpaid portion of this month's interest (after payments). */
export const computeUnpaidPartialInterest = (borrower, payments) => {
  const now = new Date();
  const due = calcInterestDue(borrower);
  const paid = getInterestPaidInPeriod(payments, now.getFullYear(), now.getMonth());
  if (paid <= 0 || paid >= due) return 0;
  return due - paid;
};

/** Compute lateDays: how many days after dueDate was the payment made.
 *  Returns 0 if paid on time or dueDate is missing. */
export const computeLateDays = (paymentDateStr, dueDateStr) => {
  if (!paymentDateStr || !dueDateStr) return 0;
  const pay = parseDateStr(paymentDateStr);
  const due = parseDateStr(dueDateStr);
  if (!isValidDate(pay) || !isValidDate(due)) return 0;
  const diff = Math.floor((pay.getTime() - due.getTime()) / (24 * 60 * 60 * 1000));
  return Math.max(0, diff);
};

export const buildPaymentPayload = (form, borrower = null) => {
  const allocation = form.allocation || "principal";
  const date = form.date;
  const note = form.note || "";

  // Cycle fields — included for interest and split payments
  const cycleMonth = form.cycleMonth !== undefined ? Number(form.cycleMonth) : undefined;
  const cycleYear  = form.cycleYear  !== undefined ? Number(form.cycleYear)  : undefined;
  const dueDate    = form.dueDate    || undefined;
  const lateDays   = (dueDate && date) ? computeLateDays(date, dueDate) : 0;

  const cycleFields =
    cycleMonth !== undefined && cycleYear !== undefined
      ? { cycleMonth, cycleYear, dueDate: dueDate || null, paymentDate: date, lateDays }
      : {};

  if (allocation === "split") {
    const principalAmount = Math.round(Number(form.principalPortion) || 0);
    const interestAmount = Math.round(Number(form.interestPortion) || 0);
    const payload = {
      amount: principalAmount + interestAmount,
      allocation,
      principalAmount,
      interestAmount,
      date,
      note,
      type: "Split Payment",
      ...cycleFields,
    };
    if (borrower && interestAmount > 0) {
      const due = calcInterestDue(borrower);
      const shortfall = Math.max(0, due - interestAmount);
      if (shortfall > 0) payload.interestShortfall = shortfall;
    }
    return payload;
  }

  const amount = Math.round(Number(form.amount) || 0);
  const payload = {
    amount,
    allocation,
    principalAmount: allocation === "principal" ? amount : 0,
    interestAmount: allocation === "interest" ? amount : 0,
    date,
    note,
    type:
      allocation === "interest"
        ? "Interest Only"
        : allocation === "principal"
          ? "Principal"
          : "Payment",
    ...cycleFields,
  };

  if (borrower && allocation === "interest" && amount > 0) {
    const due = calcInterestDue(borrower);
    const shortfall = Math.max(0, due - amount);
    if (shortfall > 0) payload.interestShortfall = shortfall;
  }

  return payload;
};

export const paymentToForm = (p, borrower) => {
  const interestDue = calcInterestDue(borrower);
  const now = new Date();
  const cycleBase = {
    cycleMonth: p.cycleMonth !== undefined ? p.cycleMonth : now.getMonth(),
    cycleYear:  p.cycleYear  !== undefined ? p.cycleYear  : now.getFullYear(),
    dueDate:    p.dueDate    || null,
  };
  if (p.allocation === "split" || (p.principalAmount && p.interestAmount)) {
    return {
      allocation: "split",
      amount: "",
      principalPortion: p.principalAmount ?? "",
      interestPortion: p.interestAmount ?? "",
      date: p.date || formatLocalDateInput(),
      note: p.note || "",
      ...cycleBase,
    };
  }
  if (p.allocation === "interest" || p.type === "Interest Only") {
    return {
      allocation: "interest",
      amount: p.amount ?? interestDue,
      principalPortion: "",
      interestPortion: "",
      date: p.date || formatLocalDateInput(),
      note: p.note || "",
      ...cycleBase,
    };
  }
  return {
    allocation: "principal",
    amount: p.amount ?? borrower?.emiAmount ?? "",
    principalPortion: "",
    interestPortion: "",
    date: p.date || formatLocalDateInput(),
    note: p.note || "",
    ...cycleBase,
  };
};

export const defaultPaymentForm = (borrower, cycleMonth = null, cycleYear = null, dueDate = null) => {
  const interestDue = calcInterestDue(borrower);
  const unpaid = borrower?.unpaidInterestPartial ?? 0;
  const isEmi = borrower?.loanType === "emi";
  const now = new Date();
  return {
    allocation: isEmi ? "interest" : interestDue > 0 ? "interest" : "principal",
    amount: isEmi ? interestDue : interestDue || borrower?.emiAmount || "",
    principalPortion: "",
    interestPortion: "",
    date: formatLocalDateInput(),
    note: unpaid > 0 ? `Prior unpaid interest: ₹${unpaid.toLocaleString()}` : "",
    cycleMonth: cycleMonth !== null ? cycleMonth : now.getMonth(),
    cycleYear:  cycleYear  !== null ? cycleYear  : now.getFullYear(),
    dueDate:    dueDate    || null,
  };
};
