import { useApp } from "../context/AppContext";
import { StatCard } from "../components/ui";
import { useNavigate } from "react-router-dom";

const PenaltiesPage = () => {
  const { borrowers } = useApp();
  const navigate = useNavigate();

  const all = [];
  borrowers.forEach(b => (b.penalties||[]).forEach(p => all.push({...p,borrower:b})));
  
  // Show overdue warning only for borrowers with actual penalties
  const overdue = borrowers.filter(b=>b.status==="overdue" && (b.totalPenalties > 0 || (b.penalties||[]).length > 0));
  const total   = all.reduce((s,p)=>s+(p.amount||0),0);
  const collected = all.reduce((s,p)=>s+(p.paid||0),0);
  const pending = total - collected;

  return (
    <div className="page-fade space-y-5">
      {overdue.length > 0 && (
        <div className="p-4 rounded-xl bg-amber-500/8 border border-amber-500/25 text-amber-400 text-sm">
          ⚠️ {overdue.length} borrower(s) are overdue. Consider adding penalties.
        </div>
      )}
      <div className="flex items-center justify-between">
        <h1 className="text-base font-bold text-primary">Penalty Management</h1>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Penalties"  value={`₹${total.toLocaleString()}`}  icon="💢" color="red"    />
        <StatCard label="Penalty Collected" value={`₹${collected.toLocaleString()}`}  icon="✅" color="emerald"    />
        <StatCard label="Pending Penalties"  value={`₹${pending.toLocaleString()}`}               icon="⏳" color="amber"  />
        <StatCard label="Avg Penalty"      value={all.length?`₹${Math.round(total/all.length).toLocaleString()}`:"₹0"} icon="📊" color="purple" />
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        {/* Mobile cards */}
        <div className="space-y-3 sm:hidden">
          {all.map((p) => (
            <div key={`m-${p.borrower.id}-${p.id}`} className="p-3 bg-[var(--bg-surface)] rounded-lg" onClick={()=>navigate(`/borrowers/${p.borrower.id}`)}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg flex items-center justify-center text-sm font-bold" style={{background:p.borrower.color+'22',color:p.borrower.color}}>{p.borrower.name?.[0]}</div>
                  <div>
                    <div className="text-sm font-semibold text-primary">{p.borrower.name}</div>
                    <div className="text-xs text-muted">{p.type}</div>
                  </div>
                </div>
                <div className="text-sm font-bold text-red-400">₹{(p.amount||0).toLocaleString()}</div>
              </div>
              <div className="mt-2 flex items-center justify-between text-[10px] text-muted">
                <div>Paid: ₹{(p.paid||0).toLocaleString()}</div>
                <div>Date: {p.date}</div>
              </div>
            </div>
          ))}
          {all.length===0 && <div className="text-center text-muted py-6">✅ No penalties recorded</div>}
        </div>

        {/* Table for sm and up */}
        <div className="hidden sm:block overflow-x-auto card">
          <h2 className="font-bold text-sm text-primary mb-4">All Penalty Records</h2>
          <table className="w-full text-sm">
            <thead>
              <tr>{["Borrower","Amount","Collected","Pending","Type","Date"].map(h=>(
                <th key={h} className="table-header text-xs">{h}</th>
              ))}</tr>
            </thead>
            <tbody>
              {all.map((p)=>(
                <tr key={`${p.borrower.id}-${p.id}`} className="hover:bg-[var(--bg-surface)] cursor-pointer transition-colors"
                    onClick={()=>navigate(`/borrowers/${p.borrower.id}`)}>
                  <td className="table-cell">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold"
                           style={{background:p.borrower.color+'22',color:p.borrower.color}}>
                        {p.borrower.name?.[0]}
                      </div>
                      <span className="text-xs">{p.borrower.name}</span>
                    </div>
                  </td>
                  <td className="table-cell font-bold text-red-400 text-xs">₹{(p.amount||0).toLocaleString()}</td>
                  <td className="table-cell font-bold text-emerald-400 text-xs">₹{(p.paid||0).toLocaleString()}</td>
                  <td className="table-cell font-bold text-amber-400 text-xs">₹{((p.amount||0)-(p.paid||0)).toLocaleString()}</td>
                  <td className="table-cell text-xs"><span className="badge-overdue text-[10px]">{p.type}</span></td>
                    <td className="table-cell text-xs text-muted">{p.date}</td>
                </tr>
              ))}
                {all.length===0&&<tr><td colSpan={6} className="text-center py-10 text-muted text-sm">✅ No penalties recorded</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="space-y-5">
          <div className="card">
            <h2 className="font-bold text-sm text-primary mb-4">Penalty Collection Summary</h2>
            <div className="space-y-3">
              <div className="p-3 bg-[var(--bg-surface)] rounded-xl">
                <div className="text-[10px] text-muted uppercase tracking-wider font-semibold mb-1">Total Penalties</div>
                <div className="text-2xl font-extrabold text-red-400">₹{total.toLocaleString()}</div>
              </div>
              <div className="p-3 bg-[var(--bg-surface)] rounded-xl">
                <div className="text-[10px] text-muted uppercase tracking-wider font-semibold mb-1">Collected</div>
                <div className="text-2xl font-extrabold text-emerald-400">₹{collected.toLocaleString()}</div>
              </div>
              <div className="p-3 bg-[var(--bg-surface)] rounded-xl">
                <div className="text-[10px] text-muted uppercase tracking-wider font-semibold mb-1">Pending</div>
                <div className="text-2xl font-extrabold text-amber-400">₹{pending.toLocaleString()}</div>
              </div>
              {total > 0 && (
                <div className="p-3 bg-[var(--bg-surface)] rounded-xl">
                  <div className="text-[10px] text-muted uppercase tracking-wider font-semibold mb-2">Collection Rate</div>
                  <div className="h-2 bg-[#0f1419] rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-gradient-to-r from-emerald-400 to-emerald-500 transition-all"
                      style={{width: `${(collected/total)*100}%`}}
                    />
                  </div>
                  <div className="text-sm font-bold text-emerald-400 mt-2">{Math.round((collected/total)*100)}% Collected</div>
                </div>
              )}
            </div>
          </div>

          <div className="card">
            <h2 className="font-bold text-sm text-primary mb-4">Overdue Borrowers</h2>
            {overdue.length===0?(
              <div className="text-center py-10 text-muted text-sm">🎉 No overdue borrowers!</div>
            ):overdue.map(b=>(
              <div key={b.id} className="flex items-center gap-3 py-3 border-b border-[var(--border)] last:border-0">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center font-bold text-white text-sm"
                     style={{background:b.color||"#3b82f6"}}>{b.name?.[0]}</div>
                <div className="flex-1">
                  <div className="text-sm font-semibold text-primary">{b.name}</div>
                  <div className="text-xs text-muted">₹{(b.remaining||0).toLocaleString()} remaining · {b.phone}</div>
                </div>
                <button className="btn-primary text-[10px] px-2 py-1" onClick={()=>navigate(`/borrowers/${b.id}`)}>
                  Manage →
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
export default PenaltiesPage;
