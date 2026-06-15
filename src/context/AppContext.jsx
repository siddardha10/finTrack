// ============================================================
//  AppContext — global borrower data + actions
// ============================================================
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { subscribeToBorrowers, addBorrower, updateBorrower,
         deleteBorrower, addPayment, updatePayment, deletePayment as deletePaymentRecord, addPenalty,
         updatePenalty, deletePenalty,
         capitalizeCompoundInterest, maybeAutoCapitalizeCompound } from "../firebase/firestore";

import { sumInterestCollected, computeUnpaidPartialInterest } from "../utils/loanCalculations";
import { generateFintrackReport } from "../utils/generateReportPdf";
import { useAuth } from "./AuthContext";
import toast from "react-hot-toast";

const AppContext = createContext(null);

export const AppProvider = ({ children }) => {
  const { user } = useAuth();
  const [borrowers, setBorrowers]     = useState([]);
  const [loading, setLoading]         = useState(false);
  const fixedOverdueRef = useRef(new Set());

  // Real-time listener: whenever Firestore changes → UI updates automatically
  useEffect(() => {
    if (!user) return;
    const unsub = subscribeToBorrowers(setBorrowers);
    return unsub;
  }, [user]);

  // Auto-fix: if a borrower is marked overdue but has no penalties, set status to active
  useEffect(() => {
    borrowers.forEach(async (b) => {
      if (b.status !== "overdue" || (b.totalPenalties ?? 0) > 0 || (b.penalties?.length ?? 0) > 0) return;
      if (fixedOverdueRef.current.has(b.id)) return;
      fixedOverdueRef.current.add(b.id);
      try {
        await updateBorrower(b.id, { status: "active" });
      } catch (err) {
        fixedOverdueRef.current.delete(b.id);
        console.error(`Failed to auto-fix status for ${b.name}:`, err);
      }
    });
  }, [borrowers]);

  // ── BORROWER ACTIONS ────────────────────────────────────────
  const createBorrower = async (data) => {
    setLoading(true);
    try {
      await addBorrower(data);
      toast.success("Borrower added successfully!");
    } catch (e) {
      toast.error("Failed to add borrower: " + e.message);
    } finally { setLoading(false); }
  };

  const editBorrower = async (id, data) => {
    setLoading(true);
    try {
      await updateBorrower(id, data);
      toast.success("Borrower updated!");
    } catch (e) {
      toast.error("Update failed: " + e.message);
    } finally { setLoading(false); }
  };

  const removeBorrower = async (id) => {
    setLoading(true);
    try {
      await deleteBorrower(id);
      toast.success("Borrower deleted.");
    } catch (e) {
      toast.error("Delete failed: " + e.message);
    } finally { setLoading(false); }
  };

  // ── PAYMENT ACTIONS ─────────────────────────────────────────
  const recordPayment = async (borrowerId, paymentData) => {
    setLoading(true);
    try {
      await addPayment(borrowerId, paymentData);
      const { principalAmount = 0, interestAmount = 0 } = paymentData;
      let msg = `Payment of ₹${paymentData.amount.toLocaleString()} recorded!`;
      if (interestAmount > 0 && principalAmount === 0) {
        msg = `Interest ₹${interestAmount.toLocaleString()} recorded`;
      } else if (principalAmount > 0 && interestAmount === 0) {
        msg = `Principal ₹${principalAmount.toLocaleString()} recorded`;
      } else if (principalAmount > 0 && interestAmount > 0) {
        msg = `₹${interestAmount.toLocaleString()} interest + ₹${principalAmount.toLocaleString()} principal recorded`;
      }
      if (paymentData.interestShortfall > 0) {
        msg += ` · ₹${paymentData.interestShortfall.toLocaleString()} interest still unpaid this period`;
      }
      toast.success(msg);

      // Detect overpayment after Firestore has recalculated borrower
      const borrower = borrowers.find(b => b.id === borrowerId);
      const interestDue = borrower?.interestDueThisPeriod ?? 0;
      if (interestAmount > 0 && interestAmount > interestDue && interestDue > 0) {
        const credit = interestAmount - interestDue;
        toast(`💳 ₹${credit.toLocaleString()} overpayment stored as advance credit`, { icon: '💚', duration: 4000 });
      }

      return true;
    } catch (e) {
      toast.error("Payment failed: " + e.message);
      return false;
    } finally { setLoading(false); }
  };

  const editPayment = async (borrowerId, paymentId, paymentData) => {
    setLoading(true);
    try {
      await updatePayment(borrowerId, paymentId, paymentData);
      toast.success("Payment updated!");
      return true;
    } catch (e) {
      toast.error("Update payment failed: " + e.message);
      return false;
    } finally { setLoading(false); }
  };

  const deletePayment = async (borrowerId, paymentId) => {
    if (!window.confirm("Delete this payment permanently?")) return;
    setLoading(true);
    try {
      await deletePaymentRecord(borrowerId, paymentId);
      toast.success("Payment deleted successfully.");
    } catch (e) {
      toast.error("Delete payment failed: " + e.message);
    } finally { setLoading(false); }
  };

  const accrueInterest = async (borrowerId) => {
    setLoading(true);
    try {
      const amount = await capitalizeCompoundInterest(borrowerId);
      if (amount > 0) {
        toast.success(`₹${amount.toLocaleString()} unpaid interest added to principal`);
      } else {
        toast.error("No unpaid interest to add to principal");
      }
    } catch (e) {
      toast.error("Capitalize failed: " + e.message);
    } finally { setLoading(false); }
  };

  const checkCompoundCapitalize = async (borrowerId) => {
    try {
      await maybeAutoCapitalizeCompound(borrowerId);
    } catch { /* silent */ }
  };


  // ── PENALTY ACTIONS ─────────────────────────────────────────
  const recordPenalty = async (borrowerId, penaltyData) => {
    setLoading(true);
    try {
      await addPenalty(borrowerId, penaltyData);
      toast.success(`Penalty of ₹${Math.round(penaltyData.amount).toLocaleString()} added.`);
    } catch (e) {
      toast.error("Penalty failed: " + e.message);
    } finally { setLoading(false); }
  };

  const editPenalty = async (borrowerId, penaltyId, penaltyData) => {
    setLoading(true);
    try {
      await updatePenalty(borrowerId, penaltyId, penaltyData);
      toast.success("Penalty updated!");
    } catch (e) {
      toast.error("Update penalty failed: " + e.message);
    } finally { setLoading(false); }
  };

  const removePenalty = async (borrowerId, penaltyId) => {
    if (!window.confirm("Delete this penalty permanently?")) return;
    
    setLoading(true);
    try {
      await deletePenalty(borrowerId, penaltyId);
      
      // Give Firestore listener a moment to update
      await new Promise(r => setTimeout(r, 500));
      
      toast.success("✅ Penalty deleted successfully");
    } catch (error) {
      console.error("Penalty deletion error:", error);
      toast.error("❌ Failed to delete penalty: " + (error.message || "Unknown error"));
    } finally { 
      setLoading(false); 
    }
  };

  const computeStats = (list) => {
    const totalGiven = list.reduce((a, b) => a + (b.loanAmount || 0), 0);
    const totalRemaining = list.reduce((a, b) => a + (b.remaining || 0), 0);
    let totalInterestCollected = 0;
    let totalPrincipalCollected = 0;
    let totalUnpaidInterest = 0;
    list.forEach((b) => {
      totalInterestCollected += sumInterestCollected(b.payments);
      totalPrincipalCollected += (b.loanAmount || 0) - (b.remaining || 0);
      totalUnpaidInterest += computeUnpaidPartialInterest(b, b.payments || []);
    });
    return {
      totalGiven,
      totalRemaining,
      totalInterestCollected,
      totalPrincipalCollected,
      totalUnpaidInterest,
      totalCollected: totalPrincipalCollected + totalInterestCollected,
      active: list.filter((b) => b.status === "active").length,
      overdue: list.filter((b) => b.status === "overdue").length,
      completed: list.filter((b) => b.status === "completed").length,
    };
  };

  const stats = computeStats(borrowers);

  const exportReportPdf = () => {
    try {
      const filename = generateFintrackReport({ borrowers, stats });
      toast.success(`Downloaded ${filename}`);
    } catch (e) {
      toast.error("PDF failed: " + e.message);
    }
  };

  return (
    <AppContext.Provider value={{
      borrowers, loading, stats,
      createBorrower, editBorrower, removeBorrower,
      recordPayment, editPayment, deletePayment, recordPenalty, editPenalty, removePenalty, accrueInterest,
      checkCompoundCapitalize, exportReportPdf,
    }}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => useContext(AppContext);
