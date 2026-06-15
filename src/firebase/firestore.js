// ============================================================
//  All Firestore database operations live here.
//  REFACTORED FOR USER DATA ISOLATION
//  Structure: users/{uid}/borrowers/{id}, users/{uid}/payments/{id}, etc.
// ============================================================
import {
  collection, doc, addDoc, updateDoc, deleteDoc,
  getDocs, getDoc, query, orderBy,
  serverTimestamp, onSnapshot
} from "firebase/firestore";
import { db, auth } from "./config";
import {
  getPaymentSplit,
  calcInterestDue,
  computeUnpaidPartialInterest,
  getInterestPaidInPeriod,
  periodKey,
} from "../utils/loanCalculations";
import { generateBillingCycles, getCycleStatus, getCycleAmountDue } from "../utils/helpers";

// Helper: format a Date as YYYY-MM-DD in local time
const toYmd = (d) => {
  if (!d) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// ─── HELPER: Get current user ID ────────────────────────────
const getCurrentUserId = () => {
  const user = auth.currentUser;
  if (!user) throw new Error("User not authenticated");
  return user.uid;
};

// ─── HELPER: Build user collection references ──────────────
const userBorrowersRef = (userId) => collection(db, "users", userId, "borrowers");
const userBorrowerDoc = (userId, borrowerId) => doc(db, "users", userId, "borrowers", borrowerId);
const userPaymentsRef = (userId, borrowerId) => collection(db, "users", userId, "borrowers", borrowerId, "payments");
const userPaymentDoc = (userId, borrowerId, paymentId) => doc(db, "users", userId, "borrowers", borrowerId, "payments", paymentId);
const userPenaltiesRef = (userId, borrowerId) => collection(db, "users", userId, "borrowers", borrowerId, "penalties");
const userPenaltyDoc = (userId, borrowerId, penaltyId) => doc(db, "users", userId, "borrowers", borrowerId, "penalties", penaltyId);


// ─── BORROWERS ────────────────────────────────────────────────
export const addBorrower = async (data) => {
  const userId = getCurrentUserId();
  const ref = await addDoc(userBorrowersRef(userId), {
    ...data,
    userId, // Store for reference
    loanType: data.loanType || "simple",
    createdAt: serverTimestamp(),
    status: "active",
    remaining: data.loanAmount,
    accruedInterest: 0,
    unpaidInterestPartial: 0,
    advanceCredit: 0,
    lastOverpaymentPeriod: "",
    interestPeriodTracked: periodKey(),
  });
  return ref.id;
};

export const getBorrowers = async () => {
  const userId = getCurrentUserId();
  const snap = await getDocs(
    query(userBorrowersRef(userId), orderBy("createdAt", "desc"))
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

export const getBorrower = async (id) => {
  const userId = getCurrentUserId();
  const snap = await getDoc(userBorrowerDoc(userId, id));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
};

export const updateBorrower = async (id, data) => {
  const userId = getCurrentUserId();
  await updateDoc(userBorrowerDoc(userId, id), {
    ...data,
    updatedAt: serverTimestamp(),
  });
};

export const deleteBorrower = async (id) => {
  const userId = getCurrentUserId();
  await deleteDoc(userBorrowerDoc(userId, id));
};

const paymentFields = (paymentData) => ({
  amount: paymentData.amount,
  date: paymentData.date,
  type: paymentData.type ?? "",
  allocation: paymentData.allocation ?? "principal",
  principalAmount: paymentData.principalAmount ?? 0,
  interestAmount: paymentData.interestAmount ?? 0,
  interestShortfall: paymentData.interestShortfall ?? 0,
  note: paymentData.note ?? "",
  // ── Cycle fields (new) ────────────────────────────────────────
  cycleMonth:   paymentData.cycleMonth   !== undefined ? Number(paymentData.cycleMonth)   : null,
  cycleYear:    paymentData.cycleYear    !== undefined ? Number(paymentData.cycleYear)    : null,
  dueDate:      paymentData.dueDate      ?? null,
  paymentDate:  paymentData.paymentDate  ?? paymentData.date ?? null,
  lateDays:     paymentData.lateDays     ?? 0,
  updatedAt: serverTimestamp(),
});

/** Recompute principal, unpaid partial interest, and period totals from history. */
export const recalculateBorrowerBalance = async (borrowerId) => {
  const userId = getCurrentUserId();
  const borrower = await getBorrower(borrowerId);
  if (!borrower) return;

  const currentPeriod = periodKey();
  let payments = await getPayments(borrowerId);

  // Compound: new month → roll last month's unpaid interest into principal
  if (
    borrower.loanType === "compound" &&
    borrower.interestPeriodTracked &&
    borrower.interestPeriodTracked !== currentPeriod
  ) {
    const prevUnpaid = borrower.unpaidInterestPartial ?? borrower.accruedInterest ?? 0;
    if (prevUnpaid > 0) {
      const today = new Date().toISOString().split("T")[0];
      await addDoc(userPaymentsRef(userId, borrowerId), {
        type: "Interest Capitalized",
        allocation: "capitalize",
        amount: prevUnpaid,
        date: today,
        note: `Unpaid interest from ${borrower.interestPeriodTracked} added to principal`,
        principalAmount: 0,
        interestAmount: 0,
        createdAt: serverTimestamp(),
      });
      payments = await getPayments(borrowerId);
    }
  }

  let principal = borrower.loanAmount ?? 0;

  const sorted = [...payments].sort((a, b) => getRecordTime(a) - getRecordTime(b));
  for (const p of sorted) {
    const isCapitalize =
      p.allocation === "capitalize" ||
      p.type === "Interest Capitalized" ||
      p.type === "Interest Accrual" ||
      p.allocation === "accrual";

    if (isCapitalize) {
      principal += p.amount || 0;
      continue;
    }

    const split = getPaymentSplit(p);
    if (split.fullSettlement || split.principal === Infinity) {
      principal = 0;
      continue;
    }
    principal = Math.max(0, principal - split.principal);
  }

  const now = new Date();
  const snapshot = { ...borrower, remaining: principal, accruedInterest: 0 };
  const interestDueThisPeriod = calcInterestDue(snapshot);

  // Raw interest paid this period (may exceed interestDue if overpaid)
  const rawInterestPaid = getInterestPaidInPeriod(
    payments,
    now.getFullYear(),
    now.getMonth()
  );

  // ── Advance credit ledger ─────────────────────────────────────
  // Use lastOverpaymentPeriod to ensure each period's overpayment is only
  // added to the credit balance ONCE, even if recalc is called multiple times.
  const priorCredit = borrower.advanceCredit ?? 0;
  const lastOverpaymentPeriod = borrower.lastOverpaymentPeriod || "";
  const overpayment = Math.max(0, rawInterestPaid - interestDueThisPeriod);
  const isNewOverpaymentPeriod = overpayment > 0 && lastOverpaymentPeriod !== currentPeriod;

  // Credit consumed to fill this period's shortfall (only when rawInterestPaid < due)
  const creditApplied = Math.min(priorCredit, Math.max(0, interestDueThisPeriod - rawInterestPaid));
  const effectivePaid = rawInterestPaid + creditApplied;
  const interestPaidThisPeriod = Math.min(effectivePaid, interestDueThisPeriod);

  // New credit balance: add new overpayment (once per period), subtract what was applied
  const advanceCredit = isNewOverpaymentPeriod
    ? Math.max(0, priorCredit + overpayment - creditApplied)
    : Math.max(0, priorCredit - creditApplied);

  const unpaidInterestPartial =
    interestPaidThisPeriod > 0 && interestPaidThisPeriod < interestDueThisPeriod
      ? interestDueThisPeriod - interestPaidThisPeriod
      : 0;

  let status = borrower.status;
  if (principal === 0) status = "completed";
  else if (status === "completed") status = "active";

  const updateData = {
    remaining: principal,
    accruedInterest: unpaidInterestPartial,
    unpaidInterestPartial,
    interestDueThisPeriod,
    interestPaidThisPeriod,
    advanceCredit,
    interestPeriodTracked: currentPeriod,
    status,
  };
  // Stamp the period so we don't add this overpayment again on the next recalc
  if (isNewOverpaymentPeriod) updateData.lastOverpaymentPeriod = currentPeriod;

  await updateBorrower(borrowerId, updateData);
};

/**
 * Immediately create payment records for upcoming billing cycles
 * using the borrower's advance credit, on the same date as the original payment.
 * Does NOT call recalculateBorrowerBalance to avoid loops; directly patches advanceCredit.
 */
const autoApplyCredit = async (borrowerId, paymentDate) => {
  const userId = getCurrentUserId();
  const borrower = await getBorrower(borrowerId);
  if (!borrower || (borrower.advanceCredit ?? 0) <= 0) return;

  let remainingCredit = borrower.advanceCredit;
  const payments = await getPayments(borrowerId);

  // Build upcoming cycles up to a sensible lookahead window
  const freq = borrower.payFreq || 'monthly';
  const futureEnd = new Date();
  if      (freq === 'daily')     futureEnd.setDate(futureEnd.getDate() + 30);
  else if (freq === 'weekly')    futureEnd.setDate(futureEnd.getDate() + 84);   // ~12 weeks
  else if (freq === 'biweekly')  futureEnd.setDate(futureEnd.getDate() + 168);  // ~12 biweeks
  else if (freq === 'quarterly') futureEnd.setMonth(futureEnd.getMonth() + 12);
  else                           futureEnd.setMonth(futureEnd.getMonth() + 6);   // monthly: 6 months

  const allCycles = generateBillingCycles(borrower, futureEnd);
  const today = new Date();
  const todayMs = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();

  // Only cycles strictly in the future (not today's cycle, which user already paid)
  const upcomingCycles = allCycles.filter(c => {
    const d = new Date(c.dueDate.getFullYear(), c.dueDate.getMonth(), c.dueDate.getDate());
    return d.getTime() > todayMs;
  });

  let consumed = 0;
  for (const cycle of upcomingCycles) {
    if (remainingCredit <= 0) break;

    const { paid } = getCycleStatus(cycle, payments, borrower);
    const cycleAmt = getCycleAmountDue(borrower, cycle, cycle.prevDue || new Date(0));
    if (cycleAmt <= 0 || paid >= cycleAmt) continue; // skip fully paid

    const stillDue = cycleAmt - paid;
    // Only auto-pay if we can cover the full cycle amount
    if (remainingCredit < stillDue) break;

    const dueDateStr = toYmd(cycle.dueDate);
    await addDoc(userPaymentsRef(userId, borrowerId), {
      amount:          stillDue,
      allocation:      'interest',
      interestAmount:  stillDue,
      principalAmount: 0,
      interestShortfall: 0,
      date:            paymentDate || toYmd(new Date()),
      paymentDate:     paymentDate || toYmd(new Date()),
      note:            `Auto-applied from advance credit (cycle due: ${dueDateStr})`,
      cycleMonth:      cycle.dueDate.getMonth(),
      cycleYear:       cycle.dueDate.getFullYear(),
      dueDate:         dueDateStr,
      lateDays:        0,
      type:            'Interest Only',
      autoApplied:     true,
      createdAt:       serverTimestamp(),
    });
    consumed      += stillDue;
    remainingCredit -= stillDue;
  }

  if (consumed > 0) {
    // Directly patch advanceCredit — no full recalc to avoid infinite loop
    await updateDoc(userBorrowerDoc(userId, borrowerId), {
      advanceCredit: Math.max(0, remainingCredit),
      updatedAt: serverTimestamp(),
    });
  }
};


/** Move unpaid monthly interest into principal (compound loans). */
export const capitalizeCompoundInterest = async (borrowerId, amount = null) => {
  const userId = getCurrentUserId();
  const borrower = await getBorrower(borrowerId);
  if (!borrower) return 0;
  const payments = await getPayments(borrowerId);
  const toCapitalize =
    amount ?? computeUnpaidPartialInterest(borrower, payments);
  if (toCapitalize <= 0) return 0;

  const today = new Date().toISOString().split("T")[0];
  await addDoc(userPaymentsRef(userId, borrowerId), {
    type: "Interest Capitalized",
    allocation: "capitalize",
    amount: toCapitalize,
    principalAmount: 0,
    interestAmount: 0,
    date: today,
    note: "Unpaid interest added to principal (compound)",
    createdAt: serverTimestamp(),
  });
  await recalculateBorrowerBalance(borrowerId);
  await updateBorrower(borrowerId, { lastCapitalizedPeriod: periodKey() });
  return toCapitalize;
};

/** At month change, capitalize last month's unpaid interest into principal. */
export const maybeAutoCapitalizeCompound = async (borrowerId) => {
  const borrower = await getBorrower(borrowerId);
  if (!borrower) return 0;
  if (!borrower.interestPeriodTracked) {
    await updateBorrower(borrowerId, { interestPeriodTracked: periodKey() });
  }
  await recalculateBorrowerBalance(borrowerId);
  return 0;
};

export const accruePeriodInterest = capitalizeCompoundInterest;

// ─── PAYMENTS ─────────────────────────────────────────────────
export const addPayment = async (borrowerId, paymentData) => {
  const userId = getCurrentUserId();
  await addDoc(userPaymentsRef(userId, borrowerId), {
    ...paymentFields(paymentData),
    createdAt: serverTimestamp(),
  });
  await recalculateBorrowerBalance(borrowerId);
  // Immediately auto-apply any advance credit to upcoming cycles on the same date
  await autoApplyCredit(borrowerId, paymentData.date);
};

export const updatePayment = async (borrowerId, paymentId, paymentData) => {
  const userId = getCurrentUserId();
  await updateDoc(
    userPaymentDoc(userId, borrowerId, paymentId),
    paymentFields(paymentData)
  );
  await recalculateBorrowerBalance(borrowerId);
};

export const deletePayment = async (borrowerId, paymentId) => {
  const userId = getCurrentUserId();
  await deleteDoc(userPaymentDoc(userId, borrowerId, paymentId));
  await recalculateBorrowerBalance(borrowerId);
};

export const getPayments = async (borrowerId) => {
  const userId = getCurrentUserId();
  const snap = await getDocs(
    query(
      userPaymentsRef(userId, borrowerId),
      orderBy("createdAt", "desc")
    )
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

const getRecordTime = (record) => {
  if (!record) return 0;
  if (record.createdAt?.toDate) return record.createdAt.toDate().getTime();
  if (record.createdAt?.seconds) return record.createdAt.seconds * 1000;
  if (record.date) {
    const d = new Date(record.date);
    return isNaN(d.getTime()) ? 0 : d.getTime();
  }
  return 0;
};

// All payments across all borrowers (for Payments page)
export const getAllPayments = async () => {
  const borrowers = await getBorrowers();
  const allPayments = [];
  for (const b of borrowers) {
    const payments = await getPayments(b.id);
    payments.forEach((p) => allPayments.push({ ...p, borrower: b }));
  }
  return allPayments.sort((a, b) => getRecordTime(b) - getRecordTime(a));
};

// ─── PENALTIES ────────────────────────────────────────────────
export const addPenalty = async (borrowerId, penaltyData) => {
  const userId = getCurrentUserId();
  const penaltyAmount = Math.round(Number(penaltyData.amount) || 0);
  
  await addDoc(userPenaltiesRef(userId, borrowerId), {
    ...penaltyData,
    amount: penaltyAmount,
    paid: 0,
    createdAt: serverTimestamp(),
  });

  // Track penalty separately from principal
  const borrower = await getBorrower(borrowerId);
  if (!borrower) return;
  
  await updateBorrower(borrowerId, {
    totalPenalties: (borrower.totalPenalties ?? 0) + penaltyAmount,
    status: "overdue",
    penaltyUpdatedAt: serverTimestamp(),
  });
};

export const updatePenalty = async (borrowerId, penaltyId, penaltyData) => {
  const userId = getCurrentUserId();
  const oldPenalty = await getDoc(
    userPenaltyDoc(userId, borrowerId, penaltyId)
  );
  if (!oldPenalty.exists()) return;

  const oldAmount = oldPenalty.data().amount || 0;
  const newAmount = Math.round(Number(penaltyData.amount) || 0);
  const difference = newAmount - oldAmount;

  await updateDoc(
    userPenaltyDoc(userId, borrowerId, penaltyId),
    {
      ...penaltyData,
      amount: newAmount,
      updatedAt: serverTimestamp(),
    }
  );

  // Update total penalties if amount changed
  if (difference !== 0) {
    const borrower = await getBorrower(borrowerId);
    if (borrower) {
      await updateBorrower(borrowerId, {
        totalPenalties: Math.max(0, (borrower.totalPenalties ?? 0) + difference),
        penaltyUpdatedAt: serverTimestamp(),
      });
    }
  }
};

export const deletePenalty = async (borrowerId, penaltyId) => {
  try {
    const userId = getCurrentUserId();
    const penalty = await getDoc(
      userPenaltyDoc(userId, borrowerId, penaltyId)
    );
    if (!penalty.exists()) {
      throw new Error("Penalty not found");
    }

    const penaltyAmount = penalty.data().amount || 0;

    // Delete the penalty first
    await deleteDoc(
      userPenaltyDoc(userId, borrowerId, penaltyId)
    );

    // Get updated borrower data
    const borrower = await getBorrower(borrowerId);
    if (!borrower) {
      throw new Error("Borrower not found");
    }

    // Reduce total penalties
    const newTotalPenalties = Math.max(0, (borrower.totalPenalties ?? 0) - penaltyAmount);
    
    // Check if there are remaining penalties
    const remainingPenalties = await getPenalties(borrowerId);
    const hasRemainingPenalties = remainingPenalties.length > 0;
    
    // Update status
    const newStatus = !hasRemainingPenalties && borrower.status === "overdue" ? "active" : borrower.status;
    
    await updateBorrower(borrowerId, {
      totalPenalties: newTotalPenalties,
      status: newStatus,
      penaltyUpdatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.error("Error deleting penalty:", err);
    throw err;
  }
};

export const getPenalties = async (borrowerId) => {
  const userId = getCurrentUserId();
  const snap = await getDocs(
    query(
      userPenaltiesRef(userId, borrowerId),
      orderBy("createdAt", "desc")
    )
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

export const getAllPenalties = async () => {
  const borrowers = await getBorrowers();
  const all = [];
  for (const b of borrowers) {
    const penalties = await getPenalties(b.id);
    penalties.forEach((p) => all.push({ ...p, borrower: b }));
  }
  return all.sort((a, b) => getRecordTime(b) - getRecordTime(a));
};

// Attach payments + penalties subcollections to each borrower doc
export const enrichBorrowers = async (borrowers) =>
  Promise.all(
    borrowers.map(async (b) => {
      const [payments, penalties] = await Promise.all([
        getPayments(b.id),
        getPenalties(b.id),
      ]);
      return { ...b, payments, penalties };
    })
  );

// Real-time listener — updates UI automatically when DB changes (USER-SCOPED)
export const subscribeToBorrowers = (callback) => {
  const unsubscribe = auth.onAuthStateChanged((user) => {
    if (!user) {
      callback([]);
      return;
    }

    let enrichVersion = 0;
    const unsubSnapshot = onSnapshot(
      query(userBorrowersRef(user.uid), orderBy("createdAt", "desc")),
      async (snap) => {
        const version = ++enrichVersion;
        const borrowers = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        const enriched = await enrichBorrowers(borrowers);
        if (version === enrichVersion) callback(enriched);
      }
    );

    return unsubSnapshot;
  });

  return unsubscribe;
};


// ─── SUPPORT TICKETS ──────────────────────────────────────────
// Stored at top-level: supportTickets/{ticketId}
// Readable only by admin (enforced in Firestore rules).

const ticketsRef = () => collection(db, "supportTickets");
const ticketDoc  = (id) => doc(db, "supportTickets", id);

export const submitSupportTicket = async (data) => {
  const user = auth.currentUser;
  await addDoc(ticketsRef(), {
    userId:    user?.uid  || "anonymous",
    userEmail: user?.email || data.email,
    name:      data.name,
    email:     data.email,
    phone:     data.phone || "",
    subject:   data.subject,
    type:      data.type,
    message:   data.message,
    status:    "open",
    createdAt: serverTimestamp(),
  });
};

export const getAllSupportTickets = async () => {
  const snap = await getDocs(query(ticketsRef(), orderBy("createdAt", "desc")));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

export const updateTicketStatus = async (ticketId, status) => {
  await updateDoc(ticketDoc(ticketId), { status, updatedAt: serverTimestamp() });
};

export const deleteSupportTicket = async (ticketId) => {
  await deleteDoc(ticketDoc(ticketId));
};
