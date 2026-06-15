import { createContext, useContext, useState, useMemo } from "react";
import { useApp } from "./AppContext";
import { useAuth } from "./AuthContext";
import { computeUnpaidPartialInterest } from "../utils/loanCalculations";
import { generateBillingCycles, getCycleAmountDue, getCycleStatus } from "../utils/helpers";

const NotificationContext = createContext(null);

const STORAGE_KEY = "fintrack.dismissedNotifications";

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

const addDays = (d, days) => {
  const r = new Date(d);
  r.setDate(r.getDate() + days);
  return r;
};

const toLocalYmd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const sameDay = (a, b) => startOfDay(a).getTime() === startOfDay(b).getTime();

export const NotificationProvider = ({ children }) => {
  const { borrowers } = useApp();
  const { user } = useAuth();
  const [dismissed, setDismissed] = useState(() => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); } catch { return []; }
  });

  const notifications = useMemo(() => {
    if (!user || !borrowers) return [];
    const today = startOfDay(new Date());
    const tomorrow = addDays(today, 1);
    const list = [];

    borrowers.forEach((b) => {
      if (b.status === "completed") return;

      const cycles = generateBillingCycles(b, addDays(today, 400));
      const payments = b.payments || [];

      cycles.forEach((c) => {
        const dueDay = startOfDay(c.dueDate);
        const dueKey = toLocalYmd(dueDay);
        const expected = getCycleAmountDue(b, c, c.prevDue || new Date(0));
        const { paid } = getCycleStatus(c, payments, b);
        const unpaid = expected > 0 && paid < expected;
        const amount = expected || b.emiAmount || 0;

        if (sameDay(dueDay, tomorrow) && unpaid) {
          list.push({
            id: `duetomorrow-${b.id}-${dueKey}`,
            type: "duetomorrow",
            title: "Payment due tomorrow",
            message: `${b.name} owes ₹${amount.toLocaleString()} tomorrow (${dueKey})`,
            borrowerId: b.id,
            date: dueKey,
          });
        }

        if (sameDay(dueDay, today) && unpaid) {
          list.push({
            id: `duetoday-${b.id}-${dueKey}`,
            type: "duetoday",
            title: "Payment due today",
            message: `${b.name} owes ₹${amount.toLocaleString()} today (${dueKey})`,
            borrowerId: b.id,
            date: dueKey,
          });
        }

        if (dueDay < today && unpaid) {
          list.push({
            id: `overdue-${b.id}-${dueKey}`,
            type: "overdue",
            title: "Overdue payment",
            message: `${b.name} has ₹${(expected - paid).toLocaleString()} overdue from ${dueKey}`,
            borrowerId: b.id,
            date: dueKey,
          });
        }
      });

      const unpaidInterest = computeUnpaidPartialInterest(b, payments);
      if (unpaidInterest > 0) {
        const monthKey = toLocalYmd(today).slice(0, 7);
        list.push({
          id: `interestunpaid-${b.id}-${monthKey}`,
          type: "interestunpaid",
          title: "Interest shortfall",
          message: `${b.name} has ₹${unpaidInterest.toLocaleString()} interest shortfall this month`,
          borrowerId: b.id,
        });
      }
    });

    return list.filter((n) => !dismissed.includes(n.id));
  }, [borrowers, user, dismissed]);

  const unreadCount = notifications.length;

  const dismiss = (id) => {
    setDismissed((prev) => {
      const next = Array.from(new Set([...prev, id]));
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  const dismissAll = () => {
    const ids = notifications.map((n) => n.id);
    setDismissed((prev) => {
      const next = Array.from(new Set([...prev, ...ids]));
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  return (
    <NotificationContext.Provider value={{ notifications, unreadCount, dismiss, dismissAll }}>
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => useContext(NotificationContext);
