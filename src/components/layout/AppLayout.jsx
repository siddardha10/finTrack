import { useState, useEffect, useRef } from "react";
import { NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useApp } from "../../context/AppContext";
import { useNotifications } from "../../context/NotificationContext";
import { requestPushPermission, isNotificationSupported } from "../../onesignal/config";
import WelcomeModal from "../WelcomeModal";
import FloatingHelp from "../FloatingHelp";
import toast from "react-hot-toast";

const navItems = [
  { to: "/",          label: "Dashboard",          icon: "🏠", exact: true },
  { to: "/borrowers", label: "Borrowers",           icon: "👥" },
  { to: "/payments",  label: "Payments",            icon: "💳" },
  { to: "/monthly",   label: "Monthly Collections", icon: "📅" },
  { to: "/penalties", label: "Penalties",           icon: "⚠️" },
  { to: "/reports",   label: "Reports",             icon: "📊" },
  { to: "/support",   label: "Support",             icon: "🆘" },
];

// ── NotificationContent ─────────────────────────────────────────────────────
// Shared between desktop dropdown and mobile bottom sheet

function NotificationContent({ notifications, unreadCount, dismiss, dismissAll, navigate, onClose }) {
  return (
    <>
      {/* Header */}
      <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
        <h3 className="font-bold text-sm text-primary">Notifications</h3>
        {unreadCount > 0 && (
          <button
            className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
            onClick={dismissAll}
          >
            Clear all
          </button>
        )}
      </div>

      {/* List */}
      <div className="overflow-y-auto max-h-[60vh] sm:max-h-96">
        {notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-10 text-muted text-sm">
            <span className="text-2xl">🎉</span>
            <span>All caught up!</span>
          </div>
        ) : (
          notifications.map((notif) => (
            <div
              key={notif.id}
              className="flex items-start gap-3 px-4 py-3 border-b border-[var(--border)] last:border-0 hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              onClick={() => {
                onClose();
                navigate(`/borrowers/${notif.borrowerId}`);
              }}
            >
              {/* Icon */}
              <span className="text-lg leading-none mt-0.5 shrink-0">
                {notif.type === "overdue"      ? "🚨" :
                 notif.type === "duetoday"     ? "💰" :
                 notif.type === "duetomorrow"  ? "⏰" : "🔔"}
              </span>

              {/* Text */}
              <div className="flex-1 min-w-0">
                <div className={`text-sm font-semibold leading-tight ${
                  notif.type === "overdue"     ? "text-red-400"    :
                  notif.type === "duetoday"    ? "text-orange-400" :
                  notif.type === "duetomorrow" ? "text-amber-400"  :
                  "text-blue-400"
                }`}>
                  {notif.title}
                </div>
                <div className="text-xs text-muted mt-0.5 truncate">{notif.message}</div>
                {notif.date && (
                  <div className="text-[10px] text-muted mt-0.5">{notif.date}</div>
                )}
              </div>

              {/* Dismiss */}
              <button
                className="text-muted hover:text-red-400 text-xs shrink-0 mt-0.5 p-1"
                onClick={(e) => { e.stopPropagation(); dismiss(notif.id); }}
                aria-label="Dismiss notification"
              >
                ✕
              </button>
            </div>
          ))
        )}
      </div>
    </>
  );
}

// ── AppLayout ────────────────────────────────────────────────────────────────

// Map pathname to help page key for FloatingHelp
function pathToHelpPage(path) {
  if (!path || path === '/') return 'dashboard';
  if (path.startsWith('/borrowers')) return 'borrowers';
  if (path.startsWith('/payments'))  return 'payments';
  if (path.startsWith('/monthly'))   return 'monthly';
  if (path.startsWith('/penalties')) return 'penalties';
  if (path.startsWith('/reports'))   return 'reports';
  if (path.startsWith('/support') || path.startsWith('/admin/support')) return 'support';
  return 'dashboard';
}

const AppLayout = () => {
  const { user, logout, isAdmin } = useAuth();
  const { stats }          = useApp();
  const { notifications, unreadCount, dismiss, dismissAll } = useNotifications();
  const [open, setOpen]    = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [theme, setTheme] = useState(localStorage.getItem("theme") || "dark");
  const [showPermBanner, setShowPermBanner] = useState(false);
  const [showWelcome, setShowWelcome] = useState(
    () => !localStorage.getItem("welcomeSeen")
  );
  const navigate           = useNavigate();
  const location           = useLocation();

  const bellRef        = useRef(null);
  const mobilePanelRef = useRef(null);
  const desktopPanelRef = useRef(null);

  // ── Mobile bottom-sheet drag state ──────────────────────────
  const [sheetHeight, setSheetHeight] = useState(62); // vh
  const dragRef = useRef({ active: false, startY: 0, startH: 62 });

  // ── Page title from path ────────────────────────────────────
  const pathToTitle = (path) => {
    if (!path) return '';
    if (path === '/') return 'Dashboard';
    if (path.startsWith('/borrowers')) return 'Borrowers';
    if (path.startsWith('/payments')) return 'Payments';
    if (path.startsWith('/monthly')) return 'Monthly Collections';
    if (path.startsWith('/penalties')) return 'Penalties';
    if (path.startsWith('/reports')) return 'Reports';
    return '';
  };
  const mobileTitle = pathToTitle(location.pathname);

  // ── Outside-click handler — supports both mouse and touch ───
  useEffect(() => {
    const handler = (e) => {
      const insideMobile  = mobilePanelRef.current  && mobilePanelRef.current.contains(e.target);
      const insideDesktop = desktopPanelRef.current && desktopPanelRef.current.contains(e.target);
      const insideBell    = bellRef.current         && bellRef.current.contains(e.target);
      if (!insideMobile && !insideDesktop && !insideBell) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    document.addEventListener('touchstart', handler, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handler);
      document.removeEventListener('touchstart', handler);
    };
  }, []);

  // Reset sheet height when panel opens
  useEffect(() => {
    if (notifOpen) setSheetHeight(62);
  }, [notifOpen]);

  // ── Drag handle touch handlers ───────────────────────────────
  const dragHandleRef = useRef(null);

  // Attach non-passive touchmove so we can preventDefault (stops page scroll during drag)
  useEffect(() => {
    if (!notifOpen) return;
    const el = dragHandleRef.current;
    if (!el) return;
    const onMove = (e) => {
      if (!dragRef.current.active) return;
      e.preventDefault();
      const touch = e.touches[0];
      const deltaY = dragRef.current.startY - touch.clientY;
      const screenH = window.innerHeight;
      const deltaPct = (deltaY / screenH) * 100;
      const newH = Math.min(92, Math.max(28, dragRef.current.startH + deltaPct));
      setSheetHeight(newH);
    };
    el.addEventListener('touchmove', onMove, { passive: false });
    return () => el.removeEventListener('touchmove', onMove);
  }, [notifOpen]);

  const handleDragStart = (e) => {
    const touch = e.touches[0];
    dragRef.current = { active: true, startY: touch.clientY, startH: sheetHeight };
  };

  const handleDragMove = (e) => {
    // Handled by the non-passive useEffect listener above
    if (!dragRef.current.active) return;
    const touch = e.touches[0];
    const deltaY = dragRef.current.startY - touch.clientY;
    const screenH = window.innerHeight;
    const deltaPct = (deltaY / screenH) * 100;
    const newH = Math.min(92, Math.max(28, dragRef.current.startH + deltaPct));
    setSheetHeight(newH);
  };

  const handleDragEnd = () => {
    dragRef.current.active = false;
    // Snap: <35vh → close, >78vh → full (92), else → 62vh
    setSheetHeight((h) => {
      if (h < 35) { setNotifOpen(false); return 62; }
      if (h > 78) return 92;
      return 62;
    });
  };

  // ── Notification permission banner — show after 30s ─────────
  useEffect(() => {
    if (!isNotificationSupported()) return;
    // Only suppress if user explicitly allowed (asked) or permission is already decided
    const asked = localStorage.getItem('notifPermissionAsked');
    if (asked === 'asked') return; // user already went through the flow
    if (typeof Notification !== 'undefined' && Notification.permission !== 'default') return; // already granted or denied

    const timer = setTimeout(() => setShowPermBanner(true), 5000);
    return () => clearTimeout(timer);
  }, []);

  const handleDismissBanner = () => {
    setShowPermBanner(false);
    localStorage.setItem('notifPermissionAsked', 'dismissed');
  };

  const handleAllowNotifications = async () => {
    setShowPermBanner(false);
    localStorage.setItem('notifPermissionAsked', 'asked');
    const granted = await requestPushPermission();
    if (granted) {
      toast.success('🔔 Push notifications enabled!');
    }
  };

  // ── Theme toggle ─────────────────────────────────────────────
  const handleLogout = async () => {
    await logout();
    toast.success("Logged out");
    navigate("/login");
  };

  const toggleTheme = () => {
    const newTheme = theme === "dark" ? "light" : "dark";
    setTheme(newTheme);
    localStorage.setItem("theme", newTheme);
    document.documentElement.setAttribute("data-theme", newTheme);
    if (newTheme === 'light') document.documentElement.classList.add('light');
    else document.documentElement.classList.remove('light');
  };

  return (
    <>
    <div className="flex min-h-screen w-full overflow-x-hidden" data-theme={theme}>
      {/* Mobile overlay */}
      {open && (
        <div
          className="fixed inset-0 bg-black/60 z-40 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      {/* ── SIDEBAR ─────────────────────────────────────── */}
      <aside className={`
        fixed top-0 left-0 h-full w-[240px] bg-[var(--bg-card)] border-r border-[var(--border)]
        flex flex-col z-50 transition-transform duration-300
        ${open ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0
      `}>
        {/* Logo */}
        <div className="p-5 border-b border-[var(--border)] flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center font-black text-sm text-white">
            FT
          </div>
          <div>
            <div className="font-extrabold text-sm text-primary">FinTrack</div>
            <div className="text-xs text-muted">Loan Management</div>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 py-3 overflow-y-auto">
          <div className="px-3 py-2 text-[10px] font-bold text-muted uppercase tracking-widest">
            Main Menu
          </div>
          {navItems.map(({ to, label, icon, exact }) => (
            <NavLink
              key={to}
              to={to}
              end={exact}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `nav-item ${isActive ? "active" : ""}`
              }
            >
              <span className="text-base">{icon}</span>
              <span>{label}</span>
              {label === "Penalties" && stats?.overdue > 0 && (
                <span className="ml-auto bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                  {stats.overdue}
                </span>
              )}
            </NavLink>
          ))}

          {/* Admin-only section */}
          {isAdmin && (
            <>
              <div className="px-3 py-2 mt-3 text-[10px] font-bold text-amber-400/70 uppercase tracking-widest">
                Admin
              </div>
              <NavLink
                to="/admin/support"
                onClick={() => setOpen(false)}
                className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
              >
                <span className="text-base">🛡️</span>
                <span>Support Tickets</span>
              </NavLink>
            </>
          )}
        </nav>

        {/* User */}
        <div className="p-4 border-t border-[var(--border)]">
          <div className="flex items-center gap-3 p-2 rounded-xl bg-[var(--bg-surface)] cursor-pointer group">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt="avatar"
                className="w-8 h-8 rounded-full flex-shrink-0 object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center font-bold text-xs text-white flex-shrink-0">
                {user?.email?.[0]?.toUpperCase() || "U"}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold text-primary truncate">
                {user?.displayName || user?.email}
              </div>
              <div className="text-[10px] text-muted">
                {isAdmin ? "🛡️ Admin" : "Finance Manager"}
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="text-muted hover:text-red-400 transition-colors text-xs px-1"
              title="Sign out"
            >
              ⏻
            </button>
          </div>
        </div>
      </aside>

      {/* ── MAIN ───────────────────────────────────────────────── */}
      <div className="flex-1 w-full min-w-0 lg:ml-[240px] flex flex-col min-h-screen overflow-x-hidden">
        {/* Topbar */}
        <header className="sticky top-0 z-30 bg-[var(--bg-card)] border-b border-[var(--border)] px-4 lg:px-6 h-[60px] flex items-center gap-2 w-full overflow-x-clip">
          {/* Mobile menu btn */}
          <button
            className="lg:hidden p-2 rounded-xl bg-[var(--bg-surface)] text-secondary"
            onClick={() => setOpen(true)}
          >
            ☰
          </button>
          <div className="flex-1 lg:flex lg:items-center lg:justify-start">
            <div className="lg:hidden font-semibold text-sm text-primary">{mobileTitle}</div>
          </div>
          {/* Quick stats pills */}
          <div className="hidden md:flex items-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-400 font-semibold">
              {stats?.active} Active
            </span>
            {stats?.overdue > 0 && (
              <span className="px-2.5 py-1 rounded-lg bg-red-500/10 text-red-400 font-semibold animate-pulse">
                {stats.overdue} Overdue
              </span>
            )}
          </div>

          {/* ── Notification Bell ─────────────────────────── */}
          <div className="relative">
            {/* Bell button — min 44×44px for mobile touch target */}
            <button
              ref={bellRef}
              id="notif-bell-btn"
              className="relative flex items-center justify-center w-11 h-11 rounded-xl bg-[var(--bg-surface)] text-secondary hover:text-primary transition-colors"
              onClick={() => setNotifOpen((v) => !v)}
              title="Notifications"
              aria-label="Open notifications"
            >
              🔔
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-4 h-4 bg-red-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center leading-none">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <>
                {/* ── Mobile bottom sheet (< sm) ── */}
                <div
                  className="mobile-only fixed inset-0 bg-black/50 z-40"
                  onClick={() => setNotifOpen(false)}
                />
                <div
                  ref={mobilePanelRef}
                  className="mobile-only fixed bottom-0 left-0 right-0 z-50 bg-[var(--bg-card)] border-t border-[var(--border)] rounded-t-2xl"
                  style={{
                    height: `${sheetHeight}vh`,
                    flexDirection: 'column',
                    transition: dragRef.current.active ? 'none' : 'height 0.25s cubic-bezier(0.32,0.72,0,1)',
                    willChange: 'height',
                  }}
                >
                  {/* ── Drag handle zone — touch target area ── */}
                  <div
                    ref={dragHandleRef}
                    className="flex-shrink-0 pt-3 pb-2 px-4 cursor-grab active:cursor-grabbing touch-none"
                    onTouchStart={handleDragStart}
                    onTouchMove={handleDragMove}
                    onTouchEnd={handleDragEnd}
                    style={{ userSelect: 'none' }}
                  >
                    {/* Visual drag pill only — no text */}
                    <div className="w-10 h-1 bg-[var(--border)] rounded-full mx-auto" />
                  </div>

                  {/* Scrollable content */}
                  <div style={{ overflowY: 'auto', flex: 1, overscrollBehavior: 'contain' }}>
                    <NotificationContent
                      notifications={notifications}
                      unreadCount={unreadCount}
                      dismiss={dismiss}
                      dismissAll={dismissAll}
                      navigate={navigate}
                      onClose={() => setNotifOpen(false)}
                    />
                  </div>
                </div>

                {/* ── Desktop dropdown (≥ sm) ── */}
                <div
                  ref={desktopPanelRef}
                  className="hidden sm:block absolute right-0 top-14 z-50 w-80 bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl shadow-2xl overflow-hidden"
                >
                  <NotificationContent
                    notifications={notifications}
                    unreadCount={unreadCount}
                    dismiss={dismiss}
                    dismissAll={dismissAll}
                    navigate={navigate}
                    onClose={() => setNotifOpen(false)}
                  />
                </div>
              </>
            )}
          </div>

          {/* Theme Toggle */}
          <button
            className="p-2 rounded-xl bg-[var(--bg-surface)] text-secondary hover:text-primary transition-colors"
            onClick={toggleTheme}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          >
            {theme === 'dark' ? '☀️' : '🌙'}
          </button>

          <button
            className="hidden sm:flex btn-primary text-xs px-3 py-2"
            onClick={() => navigate("/borrowers/new")}
          >
            + Add Borrower
          </button>
        </header>

        {/* ── Notification permission banner ───────────── */}
        {showPermBanner && (
          <div
            className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
            style={{
              background: 'var(--bg-surface)',
              borderBottom: '1px solid var(--border)',
            }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-lg shrink-0">🔔</span>
              <div>
                <div className="font-semibold text-primary text-xs">Enable Payment Reminders</div>
                <div className="text-muted text-[11px] mt-0.5 hidden sm:block">
                  Get notified when borrower payments are due even when app is closed
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                className="text-xs text-muted hover:text-secondary transition-colors px-2 py-1"
                onClick={handleDismissBanner}
              >
                Later
              </button>
              <button
                className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white transition-colors"
                onClick={handleAllowNotifications}
              >
                Allow Notifications
              </button>
            </div>
          </div>
        )}

        {/* Page content */}
        <main className="flex-1 p-4 lg:p-6 pb-24 lg:pb-6 overflow-x-hidden">
          <Outlet />
        </main>

        {/* Floating help button — above bottom nav on mobile */}
        <FloatingHelp page={pathToHelpPage(location.pathname)} />

        {/* Footer */}
        <footer className="hidden lg:flex items-center justify-between border-t border-[var(--border)] bg-[var(--bg-card)] px-6 py-3 text-xs text-muted">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded-md bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center font-black text-[10px] text-white">
              FT
            </div>
            <span className="font-semibold text-secondary">FinTrack</span>
            <span>&copy; {new Date().getFullYear()} — All rights reserved</span>
          </div>
          <div className="flex items-center gap-4">
            <a href="mailto:dvsnss2005@gmail.com" className="hover:text-blue-400 transition-colors">📧 Support</a>
            <span onClick={() => navigate("/support")} className="hover:text-blue-400 transition-colors cursor-pointer">Help Center</span>
            <span className="hover:text-secondary cursor-pointer">Privacy Policy</span>
            <span className="hover:text-secondary cursor-pointer">Terms of Service</span>
          </div>
        </footer>

        {/* Mobile bottom nav */}
        <nav className="fixed bottom-0 left-0 right-0 z-40 bg-[var(--bg-card)] border-t border-[var(--border)] lg:hidden">
          <div className="flex items-center justify-between px-2 py-1">
            {[
              { to: '/',          icon: '🏠', label: 'Home'      },
              { to: '/borrowers', icon: '👥', label: 'Borrowers' },
              { to: '/payments',  icon: '💳', label: 'Payments'  },
              { to: '/monthly',   icon: '📅', label: 'Monthly'   },
              { to: '/penalties', icon: '⚠️', label: 'Penalties' },
            ].map((it) => {
              const isActive = location.pathname === it.to || (it.to !== '/' && location.pathname.startsWith(it.to));
              return (
                <button
                  key={it.to}
                  onClick={() => navigate(it.to)}
                  className={`flex-1 flex flex-col items-center gap-0.5 py-1.5 transition-colors ${
                    isActive ? 'text-blue-400' : 'text-muted'
                  }`}
                >
                  <span className="text-xl leading-none">{it.icon}</span>
                  <span className={`text-[9px] font-semibold leading-none ${isActive ? 'text-blue-400' : 'text-muted'}`}>
                    {it.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>

    {/* Welcome modal — shown once on first login */}
    {showWelcome && <WelcomeModal onClose={() => setShowWelcome(false)} />}
    </>
  );
};

export default AppLayout;
