import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useEffect } from "react";
import { initOneSignalUser, isNotificationSupported } from "./onesignal/config";
import { schedulePaymentNotifications } from "./onesignal/notifications";
import { Toaster } from "react-hot-toast";
import { AuthProvider }         from "./context/AuthContext";
import { useAuth }              from "./context/AuthContext";
import { AppProvider }          from "./context/AppContext";
import { useApp }               from "./context/AppContext";
import { NotificationProvider } from "./context/NotificationContext";
import ErrorBoundary     from "./components/ErrorBoundary";
import ProtectedRoute    from "./routes/ProtectedRoute";
import AdminRoute        from "./routes/AdminRoute";
import AppLayout         from "./components/layout/AppLayout";
import LoginPage         from "./components/auth/LoginPage";
import DashboardPage     from "./pages/DashboardPage";
import BorrowersPage     from "./pages/BorrowersPage";
import BorrowerDetailPage from "./pages/BorrowerDetailPage";
import PaymentsPage      from "./pages/PaymentsPage";
import MonthlyPage       from "./pages/MonthlyPage";
import PenaltiesPage     from "./pages/PenaltiesPage";
import ReportsPage       from "./pages/ReportsPage";
import SupportPage       from "./pages/SupportPage";
import AdminSupportPage  from "./pages/AdminSupportPage";

function AppEffects() {
  const { user } = useAuth();
  const { borrowers } = useApp();

  // 1️⃣ Register user with OneSignal, then schedule notifications
  //    Must be sequential — scheduling before login means no subscription registered
  useEffect(() => {
    if (!user?.uid || !isNotificationSupported()) return;
    if (!borrowers?.length) return;

    let cancelled = false;
    (async () => {
      // Step 1: register / login with OneSignal
      await initOneSignalUser(user.uid);
      if (cancelled) return;
      // Step 2: now external_id is mapped → safe to schedule pushes
      await schedulePaymentNotifications(borrowers, user.uid);
    })();

    return () => { cancelled = true; };
  }, [user?.uid, borrowers]);

  return null;
}

export default function App() {
  useEffect(() => {
    // Initialize theme on app load
    const savedTheme = localStorage.getItem("theme") || "dark";
    document.documentElement.setAttribute("data-theme", savedTheme);
  }, []);

  return (
    <BrowserRouter>
      <ErrorBoundary>
        <AuthProvider>
          <AppProvider>
            <NotificationProvider>
              <AppEffects />
              <Toaster
                position="bottom-right"
                toastOptions={{
                  style: {
                    background: "var(--bg-surface)",
                    border: "1px solid var(--border)",
                    color: "var(--text-primary)",
                    fontSize: "13px",
                    fontFamily: "Plus Jakarta Sans, sans-serif",
                  },
                }}
              />
              <Routes>
                <Route path="/login" element={<LoginPage />} />

                {/* All app routes are protected */}
                <Route
                  element={
                    <ProtectedRoute>
                      <AppLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route index                    element={<DashboardPage />} />
                  <Route path="borrowers"         element={<BorrowersPage />} />
                  <Route path="borrowers/new"     element={<BorrowersPage />} />
                  <Route path="borrowers/:id"     element={<BorrowerDetailPage />} />
                  <Route path="payments"          element={<PaymentsPage />} />
                  <Route path="monthly"           element={<MonthlyPage />} />
                  <Route path="penalties"         element={<PenaltiesPage />} />
                  <Route path="reports"           element={<ReportsPage />} />
                  <Route path="support"           element={<SupportPage />} />
                  <Route path="*"                 element={<Navigate to="/" replace />} />
                </Route>

                {/* Admin-only routes — wrapped in same layout */}
                <Route
                  element={
                    <AdminRoute>
                      <AppLayout />
                    </AdminRoute>
                  }
                >
                  <Route path="/admin/support" element={<AdminSupportPage />} />
                </Route>
              </Routes>
            </NotificationProvider>
          </AppProvider>
        </AuthProvider>
      </ErrorBoundary>
    </BrowserRouter>
  );
}
