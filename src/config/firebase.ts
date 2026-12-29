// Firebase SDK initialization for Ruh Imperium
// This file replaces the previous env‑based config with the concrete values you provided.
// It exports the Firestore DB, Storage bucket, optional Analytics, and a timeout helper.

import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { getAnalytics, type Analytics } from "firebase/analytics";
import { getAuth, signInWithEmailAndPassword } from "firebase/auth";

// -----------------------------------------------------------------------------
// Your Firebase project credentials – copy‑paste from the Firebase console.
// -----------------------------------------------------------------------------
const firebaseConfig = {
  apiKey: "AIzaSyCHzalBGVMTP3rRAdLaUZsbpl56JhY6l54",
  authDomain: "ruh-imperium.firebaseapp.com",
  projectId: "ruh-imperium",
  storageBucket: "ruh-imperium.firebasestorage.app",
  messagingSenderId: "117266018138",
  appId: "1:117266018138:web:fe9873ad4de79a4f4dcd63",
  measurementId: "G-818PXTEQSR",
};

// Initialise Firebase app (singleton)
const app = initializeApp(firebaseConfig);

// Export core services used throughout the codebase
export const db = getFirestore(app);
export const storage = getStorage(app);
export const auth = getAuth(app);

let analyticsInstance: Analytics | null = null;
try {
  if (typeof window !== "undefined") {
    analyticsInstance = getAnalytics(app);
  }
} catch (err) {
  console.warn("[Firebase] Analytics initialization skipped:", err);
}
export const analytics = analyticsInstance;

const ADMIN_FIREBASE_EMAILS = new Set([
  "sadityasingh7990@gmail.com",
  "admin@ruhimperium.com",
]);

export const isAdminFirebaseEmail = (email?: string | null): boolean => {
  if (!email) return false;
  return ADMIN_FIREBASE_EMAILS.has(email.trim().toLowerCase());
};

/**
 * Signs into Firebase Auth using the provided admin credentials so Firestore
 * security rules (`isAdmin()`) authorize writes and deletes from any device.
 */
export const signInAdminFirebase = async (
  emailInput?: string,
  passwordInput?: string
) => {
  await auth.authStateReady().catch(() => {});
  if (auth.currentUser && isAdminFirebaseEmail(auth.currentUser.email)) {
    return auth.currentUser;
  }

  const trimmedEmail = emailInput?.trim().toLowerCase();
  const trimmedPass = passwordInput?.trim();
  const envEmail = import.meta.env.VITE_ADMIN_EMAIL?.trim().toLowerCase();
  const envPass = import.meta.env.VITE_ADMIN_PASSWORD?.trim();

  const candidates: Array<{ email: string; password: string }> = [];
  if (trimmedEmail && trimmedPass && isAdminFirebaseEmail(trimmedEmail)) {
    candidates.push({ email: trimmedEmail, password: trimmedPass });
  }
  if (trimmedPass) {
    candidates.push({ email: "sadityasingh7990@gmail.com", password: trimmedPass });
    candidates.push({ email: "admin@ruhimperium.com", password: trimmedPass });
  }
  if (envEmail && envPass) {
    candidates.push({ email: envEmail, password: envPass });
  }

  const seen = new Set<string>();
  for (const c of candidates) {
    const key = `${c.email}:${c.password}`;
    if (seen.has(key)) continue;
    seen.add(key);
    try {
      const cred = await signInWithEmailAndPassword(auth, c.email, c.password);
      return cred.user;
    } catch {
      // try next candidate
    }
  }
  return null;
};

/**
 * Ensures an active Firebase Auth session matching the admin security rules.
 * Waits for Firebase Auth persistence hydration before falling back to env vars.
 */
let authInProgressPromise: Promise<any> | null = null;

export const ensureAdminAuth = async () => {
  await auth.authStateReady().catch(() => {});
  if (auth.currentUser && isAdminFirebaseEmail(auth.currentUser.email)) {
    return auth.currentUser;
  }

  if (authInProgressPromise) {
    return authInProgressPromise;
  }

  authInProgressPromise = (async () => {
    const adminEmail = import.meta.env.VITE_ADMIN_EMAIL?.trim();
    const adminPassword = import.meta.env.VITE_ADMIN_PASSWORD?.trim();

    if (!adminEmail || !adminPassword) {
      return null;
    }

    try {
      const cred = await signInWithEmailAndPassword(auth, adminEmail, adminPassword);
      return cred.user;
    } catch {
      return null;
    }
  })().finally(() => {
    authInProgressPromise = null;
  });

  return authInProgressPromise;
};

/**
 * Helper that adds a timeout + simple error handling to any Firestore write.
 * Usage: `withTimeout(() => setDoc(...))`.
 */
export const withTimeout = async (promise: Promise<any>, ms = 25000) => {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error("Firestore write timed out"));
    }, ms);
    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((reason) => {
        clearTimeout(timer);
        reject(reason);
      });
  });
};
