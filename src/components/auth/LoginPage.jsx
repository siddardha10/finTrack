// ============================================================
//  LoginPage — Google Sign-In + Email/Password
// ============================================================
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { login } from "../../firebase/auth";
import { useAuth } from "../../context/AuthContext";
import toast from "react-hot-toast";

const GoogleIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
  </svg>
);

const LoginPage = () => {
  const [tab,      setTab]      = useState("google"); // "google" | "email"
  const [email,    setEmail]    = useState("");
  const [password, setPassword] = useState("");
  const [loading,  setLoading]  = useState(false);
  const { loginWithGoogle } = useAuth();
  const navigate = useNavigate();

  const handleGoogle = async () => {
    setLoading(true);
    try {
      await loginWithGoogle();
      navigate("/");
    } catch (err) {
      if (err.code !== "auth/popup-closed-by-user") {
        toast.error("Google sign-in failed: " + err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleEmail = async (e) => {
    e.preventDefault();
    if (!email || !password) { toast.error("Fill in both fields!"); return; }
    setLoading(true);
    try {
      await login(email, password);
      navigate("/");
    } catch (err) {
      const msg =
        err.code === "auth/user-not-found"   ? "No account with that email." :
        err.code === "auth/wrong-password"    ? "Incorrect password." :
        err.code === "auth/invalid-email"     ? "Invalid email address." :
        err.code === "auth/too-many-requests" ? "Too many attempts. Try again later." :
        "Sign-in failed. Check your credentials.";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-base)] flex items-center justify-center p-4" data-theme="dark">
      {/* Background glows */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/3 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 right-1/3 w-72 h-72 bg-purple-600/10 rounded-full blur-3xl" />
      </div>

      <div className="w-full max-w-md animate-[fadeUp_0.4s_ease] relative z-10">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center font-black text-2xl text-white mx-auto mb-4 shadow-[0_0_40px_rgba(99,102,241,0.4)]">
            FT
          </div>
          <h1 className="text-2xl font-extrabold text-primary">Welcome to FinTrack</h1>
          <p className="text-muted text-sm mt-1">Your personal loan management system</p>
        </div>

        <div className="card p-6 shadow-2xl border-[var(--border)]">
          {/* Tab switcher */}
          <div className="flex gap-1 p-1 bg-[var(--bg-surface)] rounded-xl mb-5">
            {[
              { id: "google", label: "Google Sign-In" },
              { id: "email",  label: "Email & Password" },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  tab === t.id
                    ? "bg-[var(--bg-card)] text-primary shadow"
                    : "text-muted hover:text-secondary"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Google Sign-In */}
          {tab === "google" && (
            <div className="space-y-4">
              <div className="text-center py-4">
                <p className="text-sm text-secondary mb-6">
                  Sign in securely with your Google account. No password required.
                </p>
                <button
                  onClick={handleGoogle}
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-xl border border-[var(--border)] bg-white text-gray-700 font-semibold text-sm hover:bg-gray-50 transition-all disabled:opacity-60 disabled:cursor-not-allowed shadow-sm hover:shadow-md"
                >
                  {loading ? (
                    <span className="w-5 h-5 border-2 border-gray-400 border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <GoogleIcon />
                  )}
                  {loading ? "Signing in..." : "Continue with Google"}
                </button>
              </div>
              <p className="text-center text-xs text-muted">
                Your data is private and secure · FinTrack v2.0
              </p>
            </div>
          )}

          {/* Email/Password */}
          {tab === "email" && (
            <form onSubmit={handleEmail} className="space-y-4">
              <div>
                <label className="label">Email Address</label>
                <input
                  className="input-field"
                  type="email"
                  placeholder="your@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  required
                />
              </div>
              <div>
                <label className="label">Password</label>
                <input
                  className="input-field"
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="btn-primary w-full justify-center py-3 text-sm mt-2 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Signing in...
                  </span>
                ) : "Sign In →"}
              </button>
              <p className="text-center text-xs text-muted">
                Authorized personnel only · FinTrack v2.0
              </p>
            </form>
          )}
        </div>

        {/* Footer links */}
        <p className="text-center text-xs text-muted mt-6">
          Need help?{" "}
          <a href="mailto:dvsnss2005@gmail.com" className="text-blue-400 hover:underline">
            Contact Support
          </a>
        </p>
      </div>
    </div>
  );
};

export default LoginPage;
