// ============================================================
//  AdminSupportPage — view and manage all support tickets
// ============================================================
import { useState, useEffect, useMemo } from "react";
import {
  getAllSupportTickets,
  updateTicketStatus,
  deleteSupportTicket,
} from "../firebase/firestore";
import { EmptyState } from "../components/ui";
import toast from "react-hot-toast";

const STATUS_STYLES = {
  open:        { cls: "bg-blue-500/15 text-blue-400",    label: "Open" },
  in_progress: { cls: "bg-amber-500/15 text-amber-400",  label: "In Progress" },
  resolved:    { cls: "bg-emerald-500/15 text-emerald-400", label: "Resolved" },
};

const TYPE_LABELS = {
  bug:             "🐛 Bug",
  payment_issue:   "💳 Payment",
  feature_request: "✨ Feature",
  other:           "💬 Other",
};

const AdminSupportPage = () => {
  const [tickets,  setTickets]  = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [search,   setSearch]   = useState("");
  const [filter,   setFilter]   = useState("all");
  const [expanded, setExpanded] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const data = await getAllSupportTickets();
      setTickets(data);
    } catch (err) {
      toast.error("Failed to load tickets: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleStatus = async (id, status) => {
    try {
      await updateTicketStatus(id, status);
      setTickets((prev) => prev.map((t) => t.id === id ? { ...t, status } : t));
      toast.success(`Ticket marked as ${STATUS_STYLES[status]?.label}`);
    } catch (err) {
      toast.error("Update failed: " + err.message);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this ticket permanently?")) return;
    try {
      await deleteSupportTicket(id);
      setTickets((prev) => prev.filter((t) => t.id !== id));
      toast.success("Ticket deleted.");
    } catch (err) {
      toast.error("Delete failed: " + err.message);
    }
  };

  const filtered = useMemo(() => {
    let list = tickets;
    if (filter !== "all") list = list.filter((t) => t.status === filter);
    if (search) {
      const q = search.toLowerCase();
      list = list.filter((t) =>
        t.name?.toLowerCase().includes(q) ||
        t.email?.toLowerCase().includes(q) ||
        t.subject?.toLowerCase().includes(q) ||
        t.message?.toLowerCase().includes(q)
      );
    }
    return list;
  }, [tickets, filter, search]);

  const counts = {
    all:         tickets.length,
    open:        tickets.filter((t) => t.status === "open").length,
    in_progress: tickets.filter((t) => t.status === "in_progress").length,
    resolved:    tickets.filter((t) => t.status === "resolved").length,
  };

  const formatDate = (ts) => {
    if (!ts) return "—";
    const d = ts.toDate?.() || new Date(ts);
    return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  };

  return (
    <div className="page-fade space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-primary">
            🛡️ Admin — Support Tickets
          </h1>
          <p className="text-xs text-muted mt-1">
            {counts.all} total · {counts.open} open · {counts.in_progress} in progress · {counts.resolved} resolved
          </p>
        </div>
        <button onClick={load} className="btn-secondary text-xs">
          🔄 Refresh
        </button>
      </div>

      {/* Search + Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted">🔍</span>
          <input
            className="input-field pl-9"
            placeholder="Search by name, email, or subject..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex gap-1 p-1 bg-[var(--bg-surface)] rounded-xl">
          {["all", "open", "in_progress", "resolved"].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                filter === f
                  ? "bg-[var(--bg-card)] text-primary shadow"
                  : "text-muted hover:text-secondary"
              }`}
            >
              {f === "all" ? "All" : f === "in_progress" ? "In Progress" : f.charAt(0).toUpperCase() + f.slice(1)}
              {" "}({counts[f] ?? 0})
            </button>
          ))}
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <div className="text-center py-16">
          <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-muted text-sm">Loading tickets...</p>
        </div>
      )}

      {/* Empty */}
      {!loading && filtered.length === 0 && (
        <EmptyState
          icon="🎉"
          title="No tickets found"
          sub={search || filter !== "all" ? "Try a different filter or search term" : "No support requests yet!"}
        />
      )}

      {/* Ticket Table */}
      {!loading && filtered.length > 0 && (
        <div className="card overflow-x-auto p-0">
          <table className="w-full">
            <thead>
              <tr>
                {["User", "Type", "Subject", "Date", "Status", "Actions"].map((h) => (
                  <th key={h} className="table-header first:rounded-tl-2xl last:rounded-tr-2xl">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((t) => (
                <>
                  <tr
                    key={t.id}
                    className="hover:bg-[var(--bg-surface)] cursor-pointer transition-colors"
                    onClick={() => setExpanded(expanded === t.id ? null : t.id)}
                  >
                    <td className="table-cell">
                      <div className="font-semibold text-primary text-xs">{t.name}</div>
                      <div className="text-[10px] text-muted">{t.email}</div>
                      {t.phone && <div className="text-[10px] text-muted">{t.phone}</div>}
                    </td>
                    <td className="table-cell">
                      <span className="text-xs font-semibold">{TYPE_LABELS[t.type] || t.type}</span>
                    </td>
                    <td className="table-cell max-w-[200px]">
                      <div className="text-xs font-semibold text-primary truncate">{t.subject}</div>
                      <div className="text-[10px] text-muted truncate">{t.message}</div>
                    </td>
                    <td className="table-cell text-xs">{formatDate(t.createdAt)}</td>
                    <td className="table-cell">
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ${STATUS_STYLES[t.status]?.cls}`}>
                        {STATUS_STYLES[t.status]?.label || t.status}
                      </span>
                    </td>
                    <td className="table-cell">
                      <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                        <select
                          value={t.status}
                          onChange={(e) => handleStatus(t.id, e.target.value)}
                          className="text-[10px] rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] text-secondary px-1.5 py-1 cursor-pointer"
                        >
                          <option value="open">Open</option>
                          <option value="in_progress">In Progress</option>
                          <option value="resolved">Resolved</option>
                        </select>
                        <button
                          onClick={() => handleDelete(t.id)}
                          className="px-2 py-1 text-[10px] rounded-lg border border-red-500/30 text-red-400 hover:bg-red-500/10 transition-colors"
                        >
                          🗑
                        </button>
                      </div>
                    </td>
                  </tr>
                  {/* Expanded message row */}
                  {expanded === t.id && (
                    <tr key={`${t.id}-expanded`}>
                      <td colSpan={6} className="px-4 py-3 bg-[var(--bg-surface)] border-b border-[var(--border)]">
                        <div className="text-xs font-bold text-muted uppercase tracking-wider mb-1">Full Message</div>
                        <p className="text-sm text-primary whitespace-pre-wrap">{t.message}</p>
                        <div className="flex gap-4 mt-2 text-[10px] text-muted">
                          <span>UserID: {t.userId}</span>
                          {t.updatedAt && <span>Updated: {formatDate(t.updatedAt)}</span>}
                        </div>
                      </td>
                    </tr>
                  )}
                </>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default AdminSupportPage;
