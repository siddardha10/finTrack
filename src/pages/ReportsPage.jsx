import { useState } from "react";
import { useApp } from "../context/AppContext";
import { StatCard, ProgressBar } from "../components/ui";
import { getLoanTypeLabel } from "../utils/loanCalculations";
import { generateBorrowerReport } from "../utils/generateReportPdf";
import { inferPaymentLateDays, inferPaymentCycleInfo } from "../utils/helpers";
import toast from "react-hot-toast";

const CYCLE_MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const cycleLabelFor = (p) => (p.cycleMonth !== undefined && p.cycleMonth !== null && p.cycleYear !== undefined && p.cycleYear !== null)
  ? `${CYCLE_MONTHS[p.cycleMonth]} ${p.cycleYear}` : null;

const ReportsPage = () => {
  const { borrowers, stats } = useApp();
  const [selectedBorrower, setSelectedBorrower] = useState(null);
  const [generating, setGenerating] = useState(false);

  const pct = stats.totalGiven
    ? Math.round((stats.totalPrincipalCollected / stats.totalGiven) * 100)
    : 0;

  const handleGenerateReport = async () => {
    if (!selectedBorrower) {
      toast.error("Please select a borrower first");
      return;
    }
    setGenerating(true);
    try {
      generateBorrowerReport(selectedBorrower);
      toast.success(`Report generated for ${selectedBorrower.name}`);
    } catch (err) {
      toast.error("Failed to generate report");
      console.error(err);
    } finally {
      setGenerating(false);
    }
  };
  return (
    <div className="page-fade space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-primary">Finance Report</h1>
          <p className="text-xs text-muted mt-1">Portfolio Summary & Borrower Details</p>
        </div>
        <div className="text-right">
          <div className="text-[10px] text-muted uppercase tracking-wider font-semibold">Generated</div>
          <div className="text-sm font-bold text-primary">{new Date().toLocaleDateString("en-IN")}</div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Disbursed" value={`₹${(stats.totalGiven / 1000).toFixed(1)}K`} icon="💰" color="blue" />
        <StatCard label="Principal Collected" value={`₹${(stats.totalPrincipalCollected / 1000).toFixed(1)}K`} icon="✅" color="emerald" sub={`${pct}% recovery`} />
        <StatCard label="Interest Collected" value={`₹${stats.totalInterestCollected.toLocaleString()}`} icon="💜" color="purple" />
        <StatCard label="Unpaid Interest" value={`₹${stats.totalUnpaidInterest.toLocaleString()}`} icon="⚡" color="amber" sub="Partial this month" />
      </div>

      {/* Key Metrics Box */}
      <div className="card bg-[var(--bg-card)] border border-[var(--border)]">
        <h2 className="font-bold text-sm text-muted mb-4">Portfolio Status</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
          {[
            { l: "Active Loans", v: stats.active, c: "text-blue-400" },
            { l: "Overdue", v: stats.overdue, c: "text-red-400" },
            { l: "Completed", v: stats.completed, c: "text-emerald-400" },
            { l: "Outstanding", v: `₹${(stats.totalRemaining / 1000).toFixed(0)}K`, c: "text-amber-400" },
          ].map(({ l, v, c }) => (
            <div key={l} className="text-center">
              <div className="text-[10px] text-muted uppercase tracking-wider font-semibold mb-1">{l}</div>
              <div className={`text-lg font-extrabold ${c}`}>{v}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Borrower Selection & Detailed Report */}
      <div className="card">
        <div className="border-b border-[var(--border)] pb-4 mb-4">
          <h2 className="font-bold text-base text-primary">Individual Borrower Report</h2>
          <p className="text-xs text-muted mt-1">Select a borrower to view details and generate their report</p>
        </div>

        {/* Borrower Selector */}
        <div className="mb-5">
          <label className="text-xs font-semibold text-secondary mb-2 block">Select Borrower</label>
          <div className="relative">
              <select
                onChange={(e) => {
                  const borrower = borrowers.find(b => b.id === e.target.value);
                  setSelectedBorrower(borrower || null);
                }}
                className="input-field cursor-pointer appearance-none"
              >
              <option value="">-- Choose a borrower --</option>
              {borrowers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.phone}) · {getLoanTypeLabel(b.loanType)}
                </option>
              ))}
            </select>
            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-muted">▼</div>
          </div>
        </div>

        {/* Selected Borrower Details */}
        {selectedBorrower && (
          <div className="border border-[var(--border)] rounded-xl p-5 bg-[var(--bg-card)]">
            {/* Borrower Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[var(--border)]">
              <div className="flex items-center gap-3">
                <div
                  className="w-12 h-12 rounded-lg flex items-center justify-center font-bold text-white text-base"
                  style={{ background: selectedBorrower.color || "#3b82f6" }}
                >
                  {selectedBorrower.name?.[0]}
                </div>
                <div>
                    <div className="font-bold text-primary">{selectedBorrower.name}</div>
                      <div className="text-xs text-muted">
                    {selectedBorrower.phone} · {selectedBorrower.address} · {selectedBorrower.occupation}
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-muted uppercase tracking-wider font-semibold">Status</div>
                <div className={`text-sm font-bold ${
                  selectedBorrower.status === "completed" ? "text-emerald-400" :
                  selectedBorrower.status === "overdue" ? "text-red-400" :
                  "text-blue-400"
                }`}>
                  {selectedBorrower.status.charAt(0).toUpperCase() + selectedBorrower.status.slice(1)}
                </div>
              </div>
            </div>

            {/* Loan Details Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-4 border-b border-[var(--border)]">
                <div>
                <div className="text-[10px] text-muted uppercase tracking-wider font-semibold mb-2">Loan Type</div>
                <div className="text-sm font-bold text-primary">{getLoanTypeLabel(selectedBorrower.loanType)}</div>
              </div>
              <div>
                <div className="text-[10px] text-muted uppercase tracking-wider font-semibold mb-2">Loan Amount</div>
                  <div className="text-sm font-bold text-blue-400">₹{(selectedBorrower.loanAmount || 0).toLocaleString()}</div>
              </div>
              <div>
                <div className="text-[10px] text-muted uppercase tracking-wider font-semibold mb-2">Outstanding</div>
                <div className="text-sm font-bold text-amber-400">₹{(selectedBorrower.remaining || 0).toLocaleString()}</div>
              </div>
              <div>
                <div className="text-[10px] text-muted uppercase tracking-wider font-semibold mb-2">Paid</div>
                <div className="text-sm font-bold text-emerald-400">₹{((selectedBorrower.loanAmount || 0) - (selectedBorrower.remaining || 0)).toLocaleString()}</div>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="py-4 border-b border-[var(--border)]">
              <div className="flex justify-between text-xs mb-2">
                <span className="text-muted">Principal Recovery Progress</span>
                <span className="font-semibold text-primary">
                  {Math.max(0, Math.min(100, selectedBorrower.loanAmount ? Math.round(((selectedBorrower.loanAmount - (selectedBorrower.remaining || 0)) / selectedBorrower.loanAmount) * 100) : 0))}% Complete
                </span>
              </div>
              <ProgressBar 
                pct={Math.max(0, Math.min(100, selectedBorrower.loanAmount ? Math.round(((selectedBorrower.loanAmount - (selectedBorrower.remaining || 0)) / selectedBorrower.loanAmount) * 100) : 0))}
                color={selectedBorrower.color || "#3b82f6"} 
                height={8} 
              />
            </div>

            {/* Interest Details */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 py-4">
              <div>
                <div className="text-[10px] text-muted uppercase tracking-wider font-semibold mb-2">Interest Type</div>
                  <div className="text-sm font-bold text-primary">
                  {selectedBorrower.interestType === "percent" ? "Percentage" : "Fixed"}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-muted uppercase tracking-wider font-semibold mb-2">Interest Rate</div>
                <div className="text-sm font-bold text-purple-400">
                  {(() => {
                    const freq = selectedBorrower.payFreq || 'monthly';
                    const freqWord = freq === 'weekly' ? 'week' : freq === 'daily' ? 'day' : freq === 'biweekly' ? '2 weeks' : freq === 'quarterly' ? 'quarter' : 'month';
                    return selectedBorrower.interestType === "percent"
                      ? `${selectedBorrower.interestValue}% /${freqWord}`
                      : `₹${selectedBorrower.interestValue} /${freqWord}`;
                  })()}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-muted uppercase tracking-wider font-semibold mb-2">Due This {(() => { const freq = selectedBorrower.payFreq || 'monthly'; return freq === 'weekly' ? 'Week' : freq === 'daily' ? 'Day' : freq === 'biweekly' ? '2 Weeks' : freq === 'quarterly' ? 'Quarter' : 'Month'; })()}</div>
                <div className="text-sm font-bold text-purple-400">₹{(selectedBorrower.interestDueThisPeriod ?? 0).toLocaleString()}</div>
              </div>
              <div>
                <div className="text-[10px] text-muted uppercase tracking-wider font-semibold mb-2">Interest Paid</div>
                <div className="text-sm font-bold text-emerald-400">₹{(selectedBorrower.interestPaidThisPeriod ?? 0).toLocaleString()}</div>
              </div>
              <div>
                <div className="text-[10px] text-muted uppercase tracking-wider font-semibold mb-2">Start Date</div>
                <div className="text-sm font-bold text-primary">{selectedBorrower.startDate || "—"}</div>
              </div>
              {(selectedBorrower.unpaidInterestPartial ?? selectedBorrower.accruedInterest ?? 0) > 0 && (
                <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-2.5">
                  <div className="text-[10px] text-red-400 uppercase tracking-wider font-semibold mb-1">Unpaid Interest</div>
                  <div className="text-sm font-bold text-red-400">₹{(selectedBorrower.unpaidInterestPartial ?? selectedBorrower.accruedInterest ?? 0).toLocaleString()}</div>
                </div>
              )}
            </div>

            {/* Payment History */}
            {selectedBorrower.payments && selectedBorrower.payments.filter(p => p.type !== "Interest Capitalized" && p.allocation !== "capitalize").length > 0 && (
              <div className="mt-4 pt-4 border-t border-[var(--border)]">
                <h3 className="font-bold text-sm text-primary mb-3">Recent Payments (Last 5)</h3>
                <div className="space-y-2">
                  {selectedBorrower.payments.filter(p => p.type !== "Interest Capitalized" && p.allocation !== "capitalize").slice(-5).reverse().map((p, i) => {
                    const cycleInfo = inferPaymentCycleInfo(p, selectedBorrower);
                    const cLabel    = cycleInfo.cycleLabel;
                    const lateDays  = cycleInfo.lateDays;
                    return (
                      <div key={i} className="flex justify-between items-start text-xs px-2 py-2 bg-[var(--bg-surface)] rounded-lg">
                        <div>
                          <span className="font-semibold text-primary">{p.date}</span>
                          <span className="text-muted ml-2">{p.type || p.allocation}</span>
                          {cLabel && (
                            <span className="ml-2 px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-500/15 text-blue-300">
                              For: {cLabel}
                            </span>
                          )}
                          {lateDays > 0 && (
                            <span className="ml-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-red-500/15 text-red-400">
                              {lateDays}d late
                            </span>
                          )}
                        </div>
                        <span className="font-bold text-emerald-400">+₹{(p.amount || 0).toLocaleString()}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Generate Report Button */}
            <div className="mt-5 pt-4 border-t border-[var(--border)] flex gap-3">
              <button
                className="btn-primary flex-1 justify-center"
                onClick={handleGenerateReport}
                disabled={generating}
              >
                {generating ? "⏳ Generating..." : "📄 Generate Report PDF"}
              </button>
            </div>
          </div>
        )}

        {!selectedBorrower && (
          <div className="text-center py-12 text-muted">
            <div className="text-4xl mb-3">👤</div>
            <p className="text-sm">Select a borrower from above to view their detailed information and generate a report</p>
          </div>
        )}
      </div>
    </div>
  );
};
export default ReportsPage;
