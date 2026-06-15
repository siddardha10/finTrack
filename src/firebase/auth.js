// ============================================================
//  Authentication helpers — email/password + Google OAuth
// ============================================================
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  GoogleAuthProvider,
  signInWithPopup,
} from "firebase/auth";
import { doc, setDoc, getDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "./config";

// ── Email / Password ─────────────────────────────────────────
export const login = (email, password) =>
  signInWithEmailAndPassword(auth, email, password);

export const logout = () => signOut(auth);

export const register = (email, password) =>
  createUserWithEmailAndPassword(auth, email, password);

export const resetPassword = (email) =>
  sendPasswordResetEmail(auth, email);

// ── Google Sign-In ───────────────────────────────────────────
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

export const signInWithGoogle = () =>
  signInWithPopup(auth, googleProvider);

// ── User Profile ─────────────────────────────────────────────
/**
 * Creates a user profile document in Firestore on first login.
 * Safe to call on every login — only writes if doc doesn't exist.
 */
export const createUserProfile = async (firebaseUser) => {
  if (!firebaseUser) return;
  try {
    const ref = doc(db, "users", firebaseUser.uid, "profile", "info");
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid:         firebaseUser.uid,
        email:       firebaseUser.email,
        displayName: firebaseUser.displayName || "",
        photoURL:    firebaseUser.photoURL || "",
        provider:    firebaseUser.providerData?.[0]?.providerId || "unknown",
        createdAt:   serverTimestamp(),
      });
    }
  } catch (e) {
    console.warn("createUserProfile failed (rules may not be deployed):", e.message);
  }
};

// ── Auth State Listener ──────────────────────────────────────
export const onAuthChange = (callback) =>
  onAuthStateChanged(auth, callback);