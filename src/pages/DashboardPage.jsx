// ============================================================
//  Dashboard Page — Mobile-first responsive layout
// ============================================================
import { useState } from "react";
import { useApp } from "../context/AppContext";
import { getPaymentDate, inferPaymentCycleInfo } from "../utils/helpers";
import { getPaymentSplit } from "../utils/loanCalculations";
import { StatCard } from "../components/ui";
import { useNavigate } from "react-router-dom";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell,
} from "recharts";

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

const DashboardPage = () => {
  const { borrowers, stats } = useApp();
  const navigate = useNavigate();
  const [bannerDismissed, setBannerDismissed] = useState(
    () => !!localStorage.getItem("dashboardBannerDismissed")
  );

  const handleDismissBanner = () => {
    localStorage.setItem("dashboardBannerDismissed", "true");
    setBannerDismissed(true);
  };

  const chartYear = new Date().getFullYear();
  const monthlyData = MONTHS.map((month, i) => {
    let principal = 0;
    let interest = 0;
    borrowers.forEach((b) => {
      (b.payments || []).forEach((p) => {
        if (p.allocation === "capitalize" || p.type === "Interest Capitalized") return;
        const split = getPaymentSplit(p);
        const d = getPaymentDate(p);
        if (d && d.getMonth() === i && d.getFullYear() === chartYear) {
          principal += split.principal;
        }
        if (split.interest > 0) {
          if (p.cycleMonth !== undefined && p.cycleMonth !== null &&
              p.cycleYear  !== undefined && p.cycleYear  !== null) {
            if (p.cycleMonth === i && p.cycleYear === chartYear) interest += split.interest;
          } else if (d && d.getMonth() === i && d.getFullYear() === chartYear) {
            interest += split.interest;
          }
        }
      });
    });
    return { month, principal, interest };
  });

  const pieData = [
    { name: "Principal collected",  value: stats.totalPrincipalCollected, color: "#10b981" },
    { name: "Interest collected",   value: stats.totalInterestCollected,  color: "#a855f7" },
    { name: "Outstanding principal",value: stats.totalRemaining,          color: "#f59e0b" },
  ].filter((d) => d.value > 0);

  const recent = [];
  borrowers.forEach((b) => {
    (b.payments || []).forEach((p) => recent.push({ ...p, borrower: b }));
  });
  recent.sort((a, b) => (getPaymentDate(b)?.getTime() || 0) - (getPaymentDate(a)?.getTime() || 0));

  const pct = stats.totalGiven
    ? Math.round((stats.totalPrincipalCollected / stats.totalGiven) * 100)
    : 0;

  return (
    <div className="page-fade space-y-4">
      {/* Disclaimer banner */}
      {!bannerDismissed && (
        <div
          className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs"
          style={{
            background: "rgba(245,158,11,0.08)",
            borderColor: "rgba(245,158,11,0.25)",
          }}
        >
          <div className="flex items-start gap-2 min-w-0">
            <span className="shrink-0 mt-0.5">📋</span>
            <span className="text-secondary leading-relaxed">
              <strong className="text-amber-400">Record-keeping only</strong> — No real transactions
              happen here. Collect payments in person and update manually.
            </span>
          </div>
          <button
            onClick={handleDismissBanner}
            className="shrink-0 w-6 h-6 rounded-lg flex items-center justify-center text-muted hover:text-primary hover:bg-[var(--bg-hover)] transition-colors text-xs"
            aria-label="Dismiss banner"
          >
            ✕
          </button>
        </div>
      )}

      {/* Page title */}
      <div className="flex items-center justify-between">
        <h1 className="text-base font-bold text-primary">Dashboard</h1>
        <span className="text-xs text-muted">{new Date().toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"})}</span>
      </div>

      {/* Overdue alert */}
      {stats.overdue > 0 && (
        <div className="flex items-center gap-3 p-3 rounded-xl bg-red-500/8 border border-red-500/25 text-red-400 text-sm">
          <span>⚠️</span>
          <span className="flex-1 text-xs"><strong>{stats.overdue}</strong> borrower(s) have overdue payments.</span>
          <button className="text-xs underline shrink-0" onClick={() => navigate("/borrowers?filter=overdue")}>
            Review →
          </button>
        </div>
      )}

      {/* ── Stat cards: 2-col on mobile, 5-col on xl ──────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">
        <StatCard label="Disbursed"     value={`₹${(stats.totalGiven / 1000).toFixed(0)}K`}                              icon="💰" color="blue"   sub="Total loans" />
        <StatCard label="Principal"     value={`₹${Math.max(0, stats.totalPrincipalCollected / 1000).toFixed(0)}K`}      icon="✅" color="emerald" sub={`${pct}% collected`} />
        <StatCard label="Interest"      value={`₹${(stats.totalInterestCollected / 1000).toFixed(1)}K`}                  icon="💜" color="purple" sub="All-time" />
        <StatCard label="Unpaid"        value={`₹${stats.totalUnpaidInterest.toLocaleString()}`}                          icon="⚡" color="amber"  sub="Interest due" />
        <StatCard label="Borrowers"     value={stats.active}                                                              icon="👥" color="blue"   sub={`${stats.overdue} overdue`} />
      </div>

      {/* ── Charts: stacked on mobile, side-by-side on lg ─────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Bar chart — full width on mobile, 2/3 on desktop */}
        <div className="card lg:col-span-2">
          <h3 className="font-bold text-sm text-primary mb-0.5">Collections {chartYear}</h3>
          <p className="text-xs text-muted mb-3">Principal vs interest received each month</p>
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={monthlyData} barGap={2} margin={{ left: -10, right: 0 }}>
              <XAxis
                dataKey="month"
                tick={{ fill: "var(--text-muted)", fontSize: 10 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis hide />
              <Tooltip
                contentStyle={{
                  background: "var(--bg-surface)",
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  fontSize: 11,
                }}
                formatter={(v) => `₹${v.toLocaleString()}`}
              />
              <Bar dataKey="principal" stackId="a" fill="#10b981" name="Principal" />
              <Bar dataKey="interest"  stackId="a" fill="#a855f7" radius={[4,4,0,0]} name="Interest" />
            </BarChart>
          </ResponsiveContainer>
          {/* Legend */}
          <div className="flex gap-4 mt-2">
            <span className="flex items-center gap-1.5 text-[10px] text-muted">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />Principal
            </span>
            <span className="flex items-center gap-1.5 text-[10px] text-muted">
              <span className="w-2.5 h-2.5 rounded-sm bg-purple-500 inline-block" />Interest
            </span>
          </div>
        </div>

        {/* Pie chart — full width on mobile, 1/3 on desktop */}
        <div className="card">
          <h3 className="font-bold text-sm text-primary mb-1">Collections Split</h3>
          {pieData.length === 0 ? (
            <div className="text-center py-10 text-muted text-xs">No data yet</div>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={130}>
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%" cy="50%"
                    innerRadius={40} outerRadius={58}
                    dataKey="value"
                    paddingAngle={3}
                  >
                    {pieData.map((e, i) => <Cell key={i} fill={e.color} />)}
                  </Pie>
                  <Tooltip formatter={(v) => `₹${v.toLocaleString()}`} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-1.5 mt-2">
                {pieData.map((d) => (
                  <div key={d.name} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-secondary">
                      <span className="w-2 h-2 rounded-full inline-block shrink-0" style={{ background: d.color }} />
                      {d.name}
                    </span>
                    <span className="font-bold text-primary">
                      ₹{(d.value / 1000).toFixed(1)}K
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── Recent Transactions ──────────────────────────────── */}
      <div className="card">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="font-bold text-sm text-primary">Recent Transactions</h3>
            <p className="text-xs text-muted">Latest payment activity</p>
          </div>
          <button className="btn-secondary text-xs" onClick={() => navigate("/payments")}>
            View All →
          </button>
        </div>

        {recent.length === 0 ? (
          <div className="text-center py-8 text-muted text-sm">No transactions yet.</div>
        ) : (
          <>
            {/* Mobile: card list */}
            <div className="flex flex-col gap-2 sm:hidden">
              {recent.slice(0, 5).map((p, i) => {
                const split = getPaymentSplit(p);
                const isInt = split.interest > 0 && split.principal === 0;
                const { cycleLabel, lateDays } = inferPaymentCycleInfo(p, p.borrower);
                return (
                  <div
                    key={p.id || i}
                    className="flex items-center gap-3 p-3 bg-[var(--bg-surface)] rounded-xl cursor-pointer active:opacity-70"
                    onClick={() => navigate(`/borrowers/${p.borrower.id}`)}
                  >
                    {/* Icon */}
                    <div className={`w-9 h-9 rounded-full flex items-center justify-center text-sm shrink-0 ${
                      isInt ? "bg-purple-500/15 text-purple-400" : "bg-emerald-500/15 text-emerald-400"
                    }`}>
                      {isInt ? "💜" : "💚"}
                    </div>
                    {/* Details */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-semibold text-primary truncate">{p.borrower.name}</span>
                        {cycleLabel && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-500/15 text-blue-300 shrink-0">{cycleLabel}</span>
                        )}
                        {lateDays > 0 && (
                          <span className="text-[9px] font-bold text-red-400 shrink-0">{lateDays}d late</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-[10px] text-muted">{p.type || p.allocation}</span>
                        <span className="text-[10px] text-muted">· {p.date}</span>
                      </div>
                    </div>
                    {/* Amount */}
                    <span className={`text-sm font-extrabold shrink-0 ${isInt ? "text-purple-400" : "text-emerald-400"}`}>
                      +₹{(p.amount || 0).toLocaleString()}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Desktop: table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr>
                    {["Borrower", "Amount", "Type", "Cycle", "Date", "Note"].map((h) => (
                      <th key={h} className="table-header">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {recent.slice(0, 8).map((p, i) => {
                    const split = getPaymentSplit(p);
                    const isInt = split.interest > 0 && split.principal === 0;
                    const { cycleLabel, lateDays } = inferPaymentCycleInfo(p, p.borrower);
                    return (
                      <tr
                        key={p.id || i}
                        className="hover:bg-[var(--bg-surface)] cursor-pointer"
                        onClick={() => navigate(`/borrowers/${p.borrower.id}`)}
                      >
                        <td className="table-cell">{p.borrower.name}</td>
                        <td className={`table-cell font-bold ${isInt ? "text-purple-400" : "text-emerald-400"}`}>
                          +₹{(p.amount || 0).toLocaleString()}
                        </td>
                        <td className="table-cell">{p.type || p.allocation}</td>
                        <td className="table-cell text-xs">
                          {cycleLabel
                            ? <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-500/15 text-blue-300">{cycleLabel}</span>
                            : <span className="text-muted">—</span>}
                          {lateDays > 0 && <span className="ml-1 text-[9px] font-bold text-red-400">{lateDays}d late</span>}
                        </td>
                        <td className="table-cell">{p.date}</td>
                        <td className="table-cell text-muted text-xs">
                          {p.interestShortfall > 0
                            ? `Partial — ₹${p.interestShortfall.toLocaleString()} unpaid`
                            : p.note || "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Bottom spacer for mobile nav */}
      <div className="h-4 lg:hidden" />
    </div>
  );
};

export default DashboardPage;
