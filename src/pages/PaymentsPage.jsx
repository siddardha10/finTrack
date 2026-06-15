import { useApp } from "../context/AppContext";
import { StatCard } from "../components/ui";
import { getPaymentDate, inferPaymentLateDays, inferPaymentCycleInfo } from "../utils/helpers";
import { useNavigate } from "react-router-dom";

const CYCLE_MONTHS_SHORT = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

const PaymentsPage = () => {
  const { borrowers, deletePayment } = useApp();
  const navigate = useNavigate();

  const all = [];
  borrowers.forEach(b => (b.payments||[]).filter(p => p.type !== "Interest Capitalized" && p.allocation !== "capitalize").forEach(p => all.push({ ...p, borrower: b })));
  all.sort((a,b) => (getPaymentDate(b)?.getTime()||0) - (getPaymentDate(a)?.getTime()||0));

  const now = new Date();
  const curMonth = now.getMonth();
  const curYear  = now.getFullYear();

  const thisMonth = all.filter(p => {
    // Cycle-aware
    if (p.cycleMonth !== undefined && p.cycleMonth !== null &&
        p.cycleYear  !== undefined && p.cycleYear  !== null) {
      return p.cycleMonth === curMonth && p.cycleYear === curYear;
    }
    // Legacy fallback
    const d = getPaymentDate(p);
    return d && d.getMonth() === curMonth && d.getFullYear() === curYear;
  });

  const total = all.reduce((s,p) => s+(p.amount||0), 0);
  const avg   = all.length ? Math.round(total/all.length) : 0;

  return (
    <div className="page-fade space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-base font-bold text-primary">All Payments</h1>
          <p className="text-xs text-muted">{all.length} total transactions</p>
        </div>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Collected"   value={`₹${(total/1000).toFixed(1)}K`}              icon="✅" color="emerald" />
        <StatCard label="Transactions"      value={all.length}                                   icon="📋" color="blue"    />
        <StatCard label="This Month"        value={`₹${thisMonth.reduce((s,p)=>s+(p.amount||0),0).toLocaleString()}`} icon="📅" color="amber" />
        <StatCard label="Avg Payment"       value={`₹${avg.toLocaleString()}`}                   icon="💰" color="purple"  />
      </div>
      {/* Mobile card list */}
      <div className="space-y-3 sm:hidden">
        {all.map((p,i) => (
          <div key={p.id||i} className="p-3 bg-[var(--bg-card)] rounded-lg border border-[var(--border)]">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-sm font-semibold text-primary">{p.borrower.name}</div>
                <div className="text-xs text-muted">{p.type || 'EMI'} · {p.date}</div>
              </div>
              <div className="text-right">
                <div className="text-sm font-bold text-emerald-400">+₹{(p.amount||0).toLocaleString()}</div>
                <div className="text-xs text-muted">{p.note||'—'}</div>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <button className="btn-secondary text-xs" onClick={() => navigate(`/borrowers/${p.borrower.id}`)}>View</button>
              {p.id && <button className="btn-primary text-xs" onClick={() => navigate(`/borrowers/${p.borrower.id}?editPayment=${p.id}`)}>Edit</button>}
              {p.id && (
                <button
                  className="btn-secondary text-xs text-red-400"
                  onClick={() => deletePayment(p.borrower.id, p.id)}
                >
                  Delete
                </button>
              )}
            </div>
          </div>
        ))}
        {all.length === 0 && (
          <div className="text-center py-6 text-muted text-sm">No payments recorded yet.</div>
        )}
      </div>

      <div className="card overflow-x-auto hidden sm:block">
        <table className="w-full">
          <thead>
            <tr>{["#","Borrower","Amount","Type","Cycle","Due Date","Date","Late","Note","Action"].map(h=>(
              <th key={h} className="table-header text-xs">{h}</th>
            ))}</tr>
          </thead>
          <tbody>
            {all.map((p,i) => {
              const cycleInfo  = inferPaymentCycleInfo(p, p.borrower);
              const cycleLabel = cycleInfo.cycleLabel;
              const dueDate    = cycleInfo.dueDate;
              const lateDays   = cycleInfo.lateDays;
              return (
              <tr key={p.id || i} className="hover:bg-[var(--bg-card)] transition-colors">
                <td className="table-cell text-muted text-xs">{i+1}</td>
                <td
                  className="table-cell cursor-pointer text-xs"
                  onClick={() => navigate(`/borrowers/${p.borrower.id}`)}
                >
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg flex items-center justify-center text-[10px] font-bold"
                         style={{background:p.borrower.color+'22',color:p.borrower.color}}>
                      {p.borrower.name?.[0]}
                    </div>
                    <span className="text-xs text-primary">{p.borrower.name}</span>
                  </div>
                </td>
                <td className="table-cell font-bold text-emerald-400 text-xs">+₹{(p.amount||0).toLocaleString()}</td>
                <td className="table-cell text-xs"><span className="badge-active text-[10px]">{p.type||'EMI'}</span></td>
                <td className="table-cell text-xs">
                  {cycleLabel
                    ? <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-500/15 text-blue-300">{cycleLabel}</span>
                    : <span className="text-muted">—</span>}
                </td>
                <td className="table-cell text-xs text-muted">{dueDate || p.dueDate || p.borrower.dueDate || '—'}</td>
                <td className="table-cell text-xs text-muted">{p.date}</td>
                <td className="table-cell text-xs">
                  {lateDays > 0
                    ? <span className="font-bold text-red-400">{lateDays}d</span>
                    : <span className="text-muted">—</span>}
                </td>
                <td className="table-cell text-muted text-xs">{p.note||'—'}</td>
                <td className="table-cell">
                  {p.id ? (
                    <div className="flex gap-1">
                      <button
                        type="button"
                        className="btn-secondary text-[10px] px-2 py-1"
                        onClick={() => navigate(`/borrowers/${p.borrower.id}?editPayment=${p.id}`)}
                      >
                        ✏️
                      </button>
                      <button
                        type="button"
                        className="btn-secondary text-[10px] px-2 py-1 text-red-400"
                        onClick={() => deletePayment(p.borrower.id, p.id)}
                      >
                        🗑️
                      </button>
                    </div>
                  ) : (
                    <span className="text-muted text-xs">—</span>
                  )}
                </td>
              </tr>
            );
            })}
            {all.length === 0 && (
              <tr><td colSpan={10} className="text-center py-12 text-muted text-sm">
                No payments recorded yet.
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
export default PaymentsPage;
