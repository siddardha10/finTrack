// ============================================================
//  SupportPage — user-facing contact & support form
// ============================================================
import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { submitSupportTicket } from "../firebase/firestore";
import { FormInput, FormSelect, FormTextarea } from "../components/ui";
import toast from "react-hot-toast";

const BLANK = {
  name: "", email: "", phone: "", subject: "",
  type: "bug", message: "",
};

const TYPES = [
  { value: "bug",             label: "🐛 Bug Report" },
  { value: "payment_issue",   label: "💳 Payment Issue" },
  { value: "feature_request", label: "✨ Feature Request" },
  { value: "other",           label: "💬 Other" },
];

const SupportPage = () => {
  const { user } = useAuth();
  const [form,    setForm]    = useState({
    ...BLANK,
    name:  user?.displayName || "",
    email: user?.email       || "",
  });
  const [sending, setSending] = useState(false);
  const [sent,    setSent]    = useState(false);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name || !form.email || !form.subject || !form.message) {
      toast.error("Please fill in all required fields.");
      return;
    }
    setSending(true);
    try {
      await submitSupportTicket(form);
      setSent(true);
      setForm({ ...BLANK, name: user?.displayName || "", email: user?.email || "" });
      toast.success("Support ticket submitted! We'll get back to you shortly.");
    } catch (err) {
      toast.error("Failed to submit: " + err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="page-fade max-w-2xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-extrabold text-primary">Contact & Support</h1>
        <p className="text-sm text-muted mt-1">
          Have an issue or question? We're here to help.
        </p>
      </div>

      {/* Quick contact info */}
      <div className="grid sm:grid-cols-2 gap-4">
        <div className="card flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-500/15 flex items-center justify-center text-xl flex-shrink-0">
            📧
          </div>
          <div>
            <div className="text-xs font-bold text-muted uppercase tracking-wider mb-1">
              Email Support
            </div>
            <a
              href="mailto:dvsnss2005@gmail.com"
              className="text-sm font-semibold text-blue-400 hover:underline"
            >
              dvsnss2005@gmail.com
            </a>
            <p className="text-xs text-muted mt-0.5">
              We typically reply within 24 hours
            </p>
          </div>
        </div>
        <div className="card flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 flex items-center justify-center text-xl flex-shrink-0">
            ⏱️
          </div>
          <div>
            <div className="text-xs font-bold text-muted uppercase tracking-wider mb-1">
              Response Time
            </div>
            <div className="text-sm font-semibold text-primary">1–2 Business Days</div>
            <p className="text-xs text-muted mt-0.5">Mon – Sat, 9 AM – 6 PM IST</p>
          </div>
        </div>
      </div>

      {/* Success state */}
      {sent && (
        <div className="card border border-emerald-500/30 bg-emerald-500/5 flex items-center gap-3">
          <span className="text-2xl">✅</span>
          <div>
            <div className="font-bold text-emerald-400">Ticket Submitted!</div>
            <div className="text-xs text-muted mt-0.5">
              We've received your message and will respond to <strong>{form.email || user?.email}</strong> soon.
            </div>
          </div>
          <button
            onClick={() => setSent(false)}
            className="ml-auto text-xs text-muted hover:text-primary"
          >
            Submit another
          </button>
        </div>
      )}

      {/* Form */}
      {!sent && (
        <div className="card">
          <h2 className="font-bold text-sm text-primary mb-4">
            📝 Submit a Support Request
          </h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="form-grid">
              <FormInput
                label="Full Name *"
                placeholder="Your name"
                value={form.name}
                onChange={(e) => set("name", e.target.value)}
              />
              <FormInput
                label="Email *"
                type="email"
                placeholder="you@email.com"
                value={form.email}
                onChange={(e) => set("email", e.target.value)}
              />
              <FormInput
                label="Phone (optional)"
                type="tel"
                placeholder="+91 XXXXX XXXXX"
                value={form.phone}
                onChange={(e) => set("phone", e.target.value)}
              />
              <FormSelect
                label="Report Type *"
                value={form.type}
                onChange={(e) => set("type", e.target.value)}
              >
                {TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </FormSelect>
            </div>
            <FormInput
              label="Subject *"
              placeholder="Brief description of your issue"
              value={form.subject}
              onChange={(e) => set("subject", e.target.value)}
            />
            <FormTextarea
              label="Message *"
              placeholder="Please describe your issue in detail — include any error messages, steps to reproduce, or screenshots if helpful."
              value={form.message}
              onChange={(e) => set("message", e.target.value)}
              style={{ minHeight: 120 }}
            />
            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-muted">
                * Required fields
              </p>
              <button
                type="submit"
                disabled={sending}
                className="btn-primary disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {sending ? (
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Sending...
                  </span>
                ) : "📤 Submit Ticket"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default SupportPage;
