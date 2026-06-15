// ============================================================
//  AuthContext — login state + Google Sign-In
// ============================================================
import { createContext, useContext, useEffect, useState } from "react";
import { onAuthChange, logout, signInWithGoogle, createUserProfile } from "../firebase/auth";

const AuthContext = createContext(null);

export const ADMIN_EMAIL = "dvsnss2005@gmail.com";

export const AuthProvider = ({ children }) => {
  const [user, setUser]       = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthChange(async (firebaseUser) => {
      if (firebaseUser) {
        try {
          await createUserProfile(firebaseUser);
        } catch (e) {
          // Don't block the app if profile creation fails (e.g. rules not deployed)
          console.warn("FinTrack: createUserProfile skipped:", e.message);
        }
      }
      setUser(firebaseUser);
      setLoading(false); // ← MUST always run
    });
    return unsub;
  }, []);

  const handleLogout = async () => {
    await logout();
    setUser(null);
  };

  const loginWithGoogle = async () => {
    const result = await signInWithGoogle();
    await createUserProfile(result.user);
    return result;
  };

  const isAdmin = user?.email === ADMIN_EMAIL;

  return (
    <AuthContext.Provider value={{ user, loading, logout: handleLogout, loginWithGoogle, isAdmin }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
