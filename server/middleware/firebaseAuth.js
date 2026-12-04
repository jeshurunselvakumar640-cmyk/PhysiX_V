/**
 * PhysiX — Firebase ID Token Authentication Middleware
 *
 * Verifies client Firebase Authentication Bearer tokens using Firebase Admin SDK.
 * Guarantees that leaderboard synchronization endpoints never trust arbitrary userId values
 * supplied in request bodies or parameters.
 */

import { getAdminAuth, isFirebaseAdminConfigured } from "../firebase-admin.js";

/**
 * Extracts Bearer token from Authorization header.
 */
export function extractBearerToken(req) {
  const header = req.headers?.authorization || req.headers?.Authorization || "";
  if (typeof header !== "string") return "";
  if (header.toLowerCase().startsWith("bearer ")) {
    return header.slice(7).trim();
  }
  return "";
}

/**
 * Strictly requires a valid Firebase ID token.
 * Sets req.authUser = { uid, name, picture, emailVerified }.
 */
export async function requireFirebaseAuth(req, res, next) {
  if (!isFirebaseAdminConfigured()) {
    return res.status(503).json({
      success: false,
      error: "Firebase Admin is not configured on the server."
    });
  }

  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({
      success: false,
      error: "Authentication required. Missing Firebase Bearer token."
    });
  }

  try {
    const adminAuth = getAdminAuth();
    if (!adminAuth) {
      return res.status(503).json({
        success: false,
        error: "Firebase Admin auth service is not available."
      });
    }
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded || !decoded.uid) {
      return res.status(401).json({
        success: false,
        error: "Invalid authentication token."
      });
    }

    // Reject spoofed userId mismatches immediately
    const claimedUid = req.body?.userId || req.body?.uid || req.params?.uid;
    if (claimedUid && String(claimedUid) !== String(decoded.uid)) {
      return res.status(403).json({
        success: false,
        error: "Forbidden: Authenticated user does not match target userId."
      });
    }

    req.authUser = {
      uid: decoded.uid,
      name: decoded.name || null,
      picture: decoded.picture || null,
      emailVerified: Boolean(decoded.email_verified)
    };
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      error: "Unauthorized: Token verification failed."
    });
  }
}

/**
 * Optionally decodes Firebase ID token if provided (for personalized read routes).
 */
export async function optionalFirebaseAuth(req, res, next) {
  const token = extractBearerToken(req);
  if (!token || !isFirebaseAdminConfigured()) {
    return next();
  }
  try {
    const adminAuth = getAdminAuth();
    const decoded = await adminAuth.verifyIdToken(token);
    if (decoded?.uid) {
      req.authUser = {
        uid: decoded.uid,
        name: decoded.name || null,
        picture: decoded.picture || null,
        emailVerified: Boolean(decoded.email_verified)
      };
    }
  } catch (_) {
    // Public read endpoints still succeed without attaching authUser
  }
  next();
}
