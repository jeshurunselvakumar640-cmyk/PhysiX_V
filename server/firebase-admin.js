/**
 * PhysiX — Server-Only Firebase Admin SDK Initialization
 * 
 * Secure server-side credential loader and singleton manager for Firebase Admin.
 * Strictly forbidden from being bundled into client or Vite builds.
 * 
 * Required Server-Side Environment Variables:
 * - FIREBASE_PROJECT_ID: (e.g., "physix-d4860")
 * - FIREBASE_CLIENT_EMAIL: (e.g., "firebase-adminsdk-xxx@physix-d4860.iam.gserviceaccount.com")
 * - FIREBASE_PRIVATE_KEY: (PEM formatted private key; escaped \n handled automatically)
 * 
 * Optional Alternative:
 * - FIREBASE_SERVICE_ACCOUNT_KEY: (Full JSON string containing project_id, client_email, private_key)
 */

import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { getMessaging } from "firebase-admin/messaging";

let adminApp = null;
let firestoreDb = null;
let authService = null;
let messagingService = null;
let mockOverrides = null;

/**
 * For unit testing: Allows tests to inject mock admin instances without requiring live credentials.
 */
export function setMockFirebaseAdmin(mocks) {
  mockOverrides = mocks;
}

/**
 * For unit testing: Clears internal singleton instances.
 */
export function _resetAdminStateForTesting() {
  adminApp = null;
  firestoreDb = null;
  authService = null;
  messagingService = null;
  mockOverrides = null;
}

function hasPemPrivateKeyShape(rawKey) {
  const formatted = formatPrivateKey(rawKey);
  return formatted.includes("-----BEGIN") && formatted.includes("PRIVATE KEY-----");
}

/**
 * Check whether required server-side Firebase Admin credentials are configured.
 * Validates presence of project_id, client_email, and private_key, and checks
 * that the private key has a recognizable PEM shape (BEGIN/END PRIVATE KEY).
 * A key that is present but not valid PEM (e.g. a raw hex string) is treated
 * as misconfigured so callers return 503 with a clear message rather than 500
 * from a failed cert() initialization.
 */
export function isFirebaseAdminConfigured() {
  if (mockOverrides) return true;

  if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
    try {
      const parsed = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
      if (!parsed.project_id || !parsed.client_email || !parsed.private_key) return false;
      const formattedKey = formatPrivateKey(parsed.private_key);
      return Boolean(formattedKey.includes("-----BEGIN") && formattedKey.includes("PRIVATE KEY-----"));
    } catch (_) {
      return false;
    }
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY;

  if (!projectId || !clientEmail || !privateKey) return false;
  const formattedKey = formatPrivateKey(privateKey);
  return Boolean(formattedKey.includes("-----BEGIN") && formattedKey.includes("PRIVATE KEY-----"));
}

/**
 * Format private key to ensure valid PEM format with actual newlines.
 */
export function formatPrivateKey(rawKey) {
  if (!rawKey || typeof rawKey !== "string") return "";
  let key = rawKey.trim();
  // Strip surrounding quotes if wrapped in .env
  if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) {
    key = key.slice(1, -1);
  }
  return key.replace(/\\n/g, "\n");
}

/**
 * Initialize or return the existing singleton Firebase Admin App.
 */
export function getAdminApp() {
  if (mockOverrides?.app) return mockOverrides.app;

  if (adminApp) return adminApp;

  const existingApps = getApps();
  if (existingApps.length > 0) {
    adminApp = existingApps[0];
    return adminApp;
  }

  if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
    let serviceAccount;
    try {
      serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
    } catch (err) {
      console.warn("[Firebase Admin] Failed to parse FIREBASE_SERVICE_ACCOUNT_KEY:", err.message);
      return null;
    }

    if (!serviceAccount.project_id || !serviceAccount.client_email || !serviceAccount.private_key) {
      console.warn("[Firebase Admin] Missing required credentials in FIREBASE_SERVICE_ACCOUNT_KEY.");
      return null;
    }

    const formattedKey = formatPrivateKey(serviceAccount.private_key);
    if (!formattedKey.includes("-----BEGIN") || !formattedKey.includes("PRIVATE KEY-----")) {
      console.warn("[Firebase Admin] FIREBASE_SERVICE_ACCOUNT_KEY private_key is not in valid PEM format.");
      return null;
    }

    try {
      adminApp = initializeApp({
        credential: cert({
          projectId: serviceAccount.project_id,
          clientEmail: serviceAccount.client_email,
          privateKey: formatPrivateKey(serviceAccount.private_key)
        })
      });
      return adminApp;
    } catch (err) {
      console.warn("[Firebase Admin] Initialization from FIREBASE_SERVICE_ACCOUNT_KEY failed:", err.message);
      return null;
    }
  }

  const projectId = process.env.FIREBASE_PROJECT_ID || "physix-d4860";
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const rawKey = process.env.FIREBASE_PRIVATE_KEY;

  if (!clientEmail || !rawKey) {
    console.warn("[Firebase Admin] FIREBASE_CLIENT_EMAIL or FIREBASE_PRIVATE_KEY not set.");
    return null;
  }

  const formattedKey = formatPrivateKey(rawKey);

  try {
    adminApp = initializeApp({
      credential: cert({
        projectId,
        clientEmail,
        privateKey: formattedKey
      })
    });
    return adminApp;
  } catch (err) {
    console.warn("[Firebase Admin] Initialization failed:", err.message);
    return null;
  }
}

/**
 * Obtain Firestore instance for server-side administrative access.
 */
export function getAdminFirestore() {
  if (mockOverrides?.firestore) return mockOverrides.firestore;
  if (firestoreDb) return firestoreDb;

  const app = getAdminApp();
  if (!app) return null;

  try {
    firestoreDb = getFirestore(app);
    return firestoreDb;
  } catch (err) {
    console.warn("[Firebase Admin] Firestore initialization failed:", err.message);
    return null;
  }
}

/**
 * Obtain Firebase Cloud Messaging instance for server-side push notification dispatch.
 */
export function getAdminMessaging() {
  if (mockOverrides?.messaging) return mockOverrides.messaging;
  if (messagingService) return messagingService;

  const app = getAdminApp();
  if (!app) return null;

  try {
    messagingService = getMessaging(app);
    return messagingService;
  } catch (err) {
    console.warn("[Firebase Admin] Messaging initialization failed:", err.message);
    return null;
  }
}

/**
 * Obtain Firebase Auth instance for server-side ID token verification.
 */
export function getAdminAuth() {
  if (mockOverrides?.auth) return mockOverrides.auth;
  if (authService) return authService;

  const app = getAdminApp();
  if (!app) return null;

  try {
    authService = getAuth(app);
    return authService;
  } catch (err) {
    console.warn("[Firebase Admin] Auth initialization failed:", err.message);
    return null;
  }
}

export default {
  getAdminApp,
  getAdminFirestore,
  getAdminAuth,
  getAdminMessaging,
  isFirebaseAdminConfigured,
  formatPrivateKey,
  setMockFirebaseAdmin,
  _resetAdminStateForTesting
};
