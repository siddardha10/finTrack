import { getPaymentSplit } from "./loanCalculations";

export const formatCurrency = (n) => '₹' + (n || 0).toLocaleString('en-IN');

export const formatDate = (d) => {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' });
};

const isValidDate = (d) => d instanceof Date && !Number.isNaN(d.getTime());

export const getLoanProgress = (borrower) => {
  if (!borrower?.loanAmount) return 0;
  return Math.round(((borrower.loanAmount - (borrower.remaining || 0)) / borrower.loanAmount) * 100);
};

export const getPaymentDate = (payment) => {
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

export const getInitials = (name) => {
  if (!name) return '?';
  return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
};

export {
  calcInterestDue,
  calcMonthlyInterest,
  calcInterestDue as calcInterest,
  calculateEmi,
  getPaymentSplit,
  getLoanTypeLabel,
  reducesPrincipal,
  LOAN_TYPES,
} from "./loanCalculations";

export const isOverdue = (dueDate) => {
  if (!dueDate) return false;
  return new Date(dueDate) < new Date();
};

export const getFreqLabel = (freqId) => {
  const map = { daily:'Daily', weekly:'Weekly', biweekly:'Bi-Weekly', monthly:'Monthly', quarterly:'Quarterly', custom:'Custom' };
  return map[freqId] || 'Monthly';
};

export const randomColor = () => {
  const colors = ['#3b82f6','#10b981','#f59e0b','#8b5cf6','#ef4444','#06b6d4','#ec4899','#f97316'];
  return colors[Math.floor(Math.random() * colors.length)];
};

// Parse YYYY-MM-DD into Date (local timezone)
export const parseDateStr = (s) => {
  if (!s) return null;
  const parts = s.split('-');
  if (parts.length !== 3) return null;
  return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
};

const addDays = (d, days) => { const r = new Date(d); r.setDate(r.getDate() + days); return r; };

const toYmd = (val) => {
  if (!val) return null;
  if (typeof val === 'string') return val.length >= 10 ? val.slice(0, 10) : null;
  if (val.toDate) {
    const d = val.toDate();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  if (val.seconds) {
    const d = new Date(val.seconds * 1000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return `${val.getFullYear()}-${String(val.getMonth() + 1).padStart(2, '0')}-${String(val.getDate()).padStart(2, '0')}`;
  }
  return null;
};

export const resolveBorrowerStartDate = (borrower) => {
  if (!borrower) return null;
  return parseDateStr(toYmd(borrower.startDate) || toYmd(borrower.createdAt));
};

const isSameDay = (a, b) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

const excludeStartCycle = (cycles, start) => {
  const filtered = cycles.filter((c) => !isSameDay(c.dueDate, start));
  let prev = null;
  filtered.forEach((c) => {
    c.prevDue = prev ? new Date(prev) : null;
    prev = c.dueDate;
  });
  return filtered;
};

export const generateBillingCycles = (borrower, upToDate = new Date()) => {
  const start = resolveBorrowerStartDate(borrower);
  if (!start) return [];
  const freq = borrower.payFreq || 'monthly';
  const payEvery = borrower.payEvery || 0;
  const cycles = [];
  let current = new Date(start);
  let prev = null;
  const end = new Date(upToDate.getFullYear(), upToDate.getMonth(), upToDate.getDate());

  // Remember the original day-of-month so we always try to land on it,
  // only clamping when a shorter month doesn't have that many days.
  const originalDay = start.getDate();

  // Helper: advance by N calendar months, preserving originalDay
  const addMonths = (date, months) => {
    const y = date.getFullYear();
    const m = date.getMonth() + months;
    const lastDay = new Date(y + Math.floor(m / 12), ((m % 12) + 12) % 12 + 1, 0).getDate();
    return new Date(y + Math.floor(m / 12), ((m % 12) + 12) % 12, Math.min(originalDay, lastDay));
  };

  if (freq === 'daily') {
    while (current <= end) {
      cycles.push({ dueDate: new Date(current), prevDue: prev ? new Date(prev) : null });
      prev = new Date(current);
      current = addDays(current, 1);
    }
    return excludeStartCycle(cycles, start);
  }

  if (freq === 'weekly' || freq === 'biweekly' || (freq === 'custom' && payEvery > 0)) {
    const interval = freq === 'weekly' ? 7 : freq === 'biweekly' ? 14 : payEvery;
    while (current <= end) {
      cycles.push({ dueDate: new Date(current), prevDue: prev ? new Date(prev) : null });
      prev = new Date(current);
      current = addDays(current, interval);
    }
    return excludeStartCycle(cycles, start);
  }

  if (freq === 'quarterly') {
    while (current <= end) {
      cycles.push({ dueDate: new Date(current), prevDue: prev ? new Date(prev) : null });
      prev = new Date(current);
      current = addMonths(current, 3);
    }
    return excludeStartCycle(cycles, start);
  }

  // monthly (default)
  while (current <= end) {
    cycles.push({ dueDate: new Date(current), prevDue: prev ? new Date(prev) : null });
    prev = new Date(current);
    current = addMonths(current, 1);
  }
  return excludeStartCycle(cycles, start);
};


const cyclePaymentAmount = (payment, borrower) => {
  if (borrower?.loanType === 'emi' && borrower?.emiAmount > 0) {
    return payment.amount || 0;
  }
  return getPaymentSplit(payment).interest || 0;
};

/**
 * Returns { paid, lateDays } for a billing cycle.
 *
 * Matching priority:
 *  1. New payments: use cycleMonth/cycleYear fields (set explicitly when recording).
 *  2. Legacy payments (no cycle fields): match by payment date falling in the same
 *     calendar month/year as the cycle's due date.
 *     Old window logic (`prev < d <= due`) was wrong — it excluded payments made
 *     just after the due date (e.g. March 13 after March 12 due) and wrongly pushed
 *     them into the next cycle's window.
 */
// Frequencies that generate multiple cycles per calendar month
const isSubMonthly = (freq) => ['daily', 'weekly', 'biweekly', 'custom'].includes(freq);

// Format a Date as YYYY-MM-DD string for reliable comparison
const toYmdStr = (d) => {
  if (!d) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};

export const getCycleStatus = (cycle, payments = [], borrower = null) => {
  const due = cycle.dueDate;
  const cycleM = due.getMonth();
  const cycleY = due.getFullYear();
  const dueDateStr = toYmdStr(due); // e.g. "2026-06-10"
  const freq = borrower?.payFreq || 'monthly';
  const subMonthly = isSubMonthly(freq);

  let paid = 0;
  let maxLateDays = 0;

  for (const p of payments || []) {
    if (p.allocation === 'capitalize' || p.type === 'Interest Capitalized') continue;

    let matches = false;
    if (p.cycleMonth !== undefined && p.cycleMonth !== null &&
        p.cycleYear  !== undefined && p.cycleYear  !== null) {
      // ── New cycle-aware matching ───────────────────────────────────────
      if (subMonthly) {
        // For weekly/daily loans: match by exact dueDate stored on payment
        const pDue = p.dueDate || null;
        matches = pDue ? (pDue === dueDateStr) : (p.cycleMonth === cycleM && p.cycleYear === cycleY);
      } else {
        matches = (p.cycleMonth === cycleM && p.cycleYear === cycleY);
      }
    } else {
      // ── Legacy fallback: same calendar month/year as due date ─────────
      const d = getPaymentDate(p);
      if (!d) continue;
      matches = (d.getMonth() === cycleM && d.getFullYear() === cycleY);
    }

    if (!matches) continue;
    paid += cyclePaymentAmount(p, borrower);
    if ((p.lateDays || 0) > maxLateDays) maxLateDays = p.lateDays || 0;
  }

  return { paid, lateDays: maxLateDays, status: paid <= 0 ? 'unpaid' : 'partial' };
};

const MONTHS_SHORT_INFER = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

/**
 * Returns inferred cycle info for any payment (new or legacy):
 *   { cycleMonth, cycleYear, cycleLabel, dueDate, lateDays }
 *
 * - New payments: uses stored cycleMonth/cycleYear/dueDate/lateDays fields.
 * - Legacy payments (missing fields): infers from the billing cycle whose due
 *   date falls in the same calendar month/year as the payment date.
 */
export const inferPaymentCycleInfo = (payment, borrower) => {
  const msDay = 24 * 60 * 60 * 1000;

  // ── New payment: all fields already stored ─────────────────────────────
  if (payment.cycleMonth !== undefined && payment.cycleMonth !== null &&
      payment.cycleYear  !== undefined && payment.cycleYear  !== null) {
    const m = Number(payment.cycleMonth);
    const y = Number(payment.cycleYear);
    return {
      cycleMonth:  m,
      cycleYear:   y,
      cycleLabel:  `${MONTHS_SHORT_INFER[m]} ${y}`,
      dueDate:     payment.dueDate || null,
      lateDays:    payment.lateDays ?? 0,
    };
  }

  // ── Legacy payment: infer from billing cycles ──────────────────────────
  const d = getPaymentDate(payment);
  if (!d || !borrower) return { cycleMonth: null, cycleYear: null, cycleLabel: null, dueDate: null, lateDays: 0 };

  const monthEnd = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
  const cycles   = generateBillingCycles(borrower, monthEnd);
  const matching = cycles.find(
    (c) => c.dueDate.getMonth() === d.getMonth() && c.dueDate.getFullYear() === d.getFullYear()
  );

  if (!matching) return { cycleMonth: null, cycleYear: null, cycleLabel: null, dueDate: null, lateDays: 0 };

  const cm = matching.dueDate.getMonth();
  const cy = matching.dueDate.getFullYear();
  const dd = matching.dueDate.getDate();
  const dueDateStr = `${cy}-${String(cm + 1).padStart(2,'0')}-${String(dd).padStart(2,'0')}`;

  const dueStart = new Date(cy, cm, dd).getTime();
  const payStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const lateDays  = Math.max(0, Math.floor((payStart - dueStart) / msDay));

  return {
    cycleMonth: cm,
    cycleYear:  cy,
    cycleLabel: `${MONTHS_SHORT_INFER[cm]} ${cy}`,
    dueDate:    dueDateStr,
    lateDays,
  };
};

/** Convenience wrapper — kept for backward compat */
export const inferPaymentLateDays = (payment, borrower) =>
  inferPaymentCycleInfo(payment, borrower).lateDays;


const MONTHS = ["January","February","March","April","May","June",
  "July","August","September","October","November","December"];

/**
 * Returns a rich status string for a billing cycle:
 *   Paid | Paid (N days late) | Partial | Partial (N days late) | Overdue | Upcoming | Due Today | Due Tomorrow
 */
export const computeCyclePaymentStatus = (cycle, payments = [], borrower = null, daysUntil = null) => {
  const expectedAmt = getCycleAmountDue(borrower, cycle, cycle.prevDue || new Date(0));
  const { paid, lateDays } = getCycleStatus(cycle, payments, borrower);

  const lateStr = lateDays > 0 ? ` (${lateDays} day${lateDays > 1 ? 's' : ''} late)` : '';

  if (expectedAmt > 0 && paid >= expectedAmt) {
    return lateDays > 0 ? `Paid (${lateDays} day${lateDays > 1 ? 's' : ''} late)` : 'Paid';
  }
  if (paid > 0) {
    return lateDays > 0 ? `Partial (${lateDays} day${lateDays > 1 ? 's' : ''} late)` : 'Partial';
  }
  // Nothing paid yet
  if (daysUntil === null) {
    const today = new Date();
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const dueStart  = new Date(cycle.dueDate.getFullYear(), cycle.dueDate.getMonth(), cycle.dueDate.getDate()).getTime();
    daysUntil = Math.floor((dueStart - todayStart) / (24 * 60 * 60 * 1000));
  }
  if (daysUntil > 1)  return 'Upcoming';
  if (daysUntil === 1) return 'Due Tomorrow';
  if (daysUntil === 0) return 'Due Today';
  return 'Overdue';
};

const getHistoricalPrincipal = (borrower, asOfDate) => {
  const payments = borrower.payments || [];
  const currentPrincipal = borrower.remaining ?? borrower.loanAmount ?? 0;
  const principalPaidAfter = payments.reduce((sum, payment) => {
    const date = getPaymentDate(payment);
    if (!date || date <= asOfDate) return sum;
    return sum + (getPaymentSplit(payment).principal || 0);
  }, 0);
  return currentPrincipal + principalPaidAfter;
};

const getPrincipalAtCycleStart = (borrower, cycle) => {
  const currentPrincipal = borrower.remaining ?? borrower.loanAmount ?? 0;
  const payments = borrower.payments || [];
  return payments.reduce((principal, payment) => {
    const date = getPaymentDate(payment);
    if (!date) return principal;
    if (cycle.prevDue && date <= cycle.prevDue) return principal;
    if (!cycle.prevDue && date <= new Date(0)) return principal;
    const split = getPaymentSplit(payment);
    return principal + (split.principal || 0);
  }, currentPrincipal);
};

export const getCycleAmountDue = (borrower, cycle, asOfDate = null) => {
  if (!borrower || !cycle) return 0;
  if (borrower.loanType === 'emi' && borrower.emiAmount > 0) {
    return borrower.emiAmount;
  }
  if (borrower.interestType === 'fixed') {
    return Number(borrower.interestValue) || 0;
  }

  const principalAtStart = asOfDate
    ? getHistoricalPrincipal(borrower, asOfDate)
    : getPrincipalAtCycleStart(borrower, cycle);
  // Rate is per-cycle: 1% weekly = 1% × principal every week
  const rate = (Number(borrower.interestValue) || 0) / 100;
  return Math.round(principalAtStart * rate);
};
