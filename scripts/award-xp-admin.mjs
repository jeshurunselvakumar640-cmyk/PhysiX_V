/**
 * PhysiX — One-time Admin Script: Award Verified XP via processXpEvent()
 *
 * Local-only admin script. Awards exactly 100 XP to a specified Firebase UID
 * using the existing server-side processXpEvent() mechanism. All validation,
 * idempotency, and security checks are preserved.
 *
 * Usage:
 *   DRY_RUN=true node scripts/award-xp-admin.mjs    # Dry run (no writes)
 *   node scripts/award-xp-admin.mjs                  # Execute award
 *
 * Environment variables (from .env):
 *   FIREBASE_PROJECT_ID
 *   FIREBASE_CLIENT_EMAIL
 *   FIREBASE_PRIVATE_KEY
 */

import 'dotenv/config';
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { processXpEvent, AUTHORITATIVE_CHALLENGE_XP } from '../server/services/leaderboardEngine.js';

const TARGET_UID = 'kmFTEmttjHaoEfL52T0bbkOaSDP2';
const TARGET_XP = 100;

const rawDryRun = process.env.DRY_RUN;
let DRY_RUN;
if (rawDryRun === undefined) {
  DRY_RUN = true; // Safe default: dry-run when not explicitly set
} else if (rawDryRun === 'true') {
  DRY_RUN = true;
} else if (rawDryRun === 'false') {
  DRY_RUN = false;
} else {
  console.error(`[admin-xp] ERROR: Invalid DRY_RUN value: "${rawDryRun}". Expected "true" or "false".`);
  process.exit(1);
}

function log(msg) {
  console.log(`[admin-xp] ${msg}`);
}

async function main() {
  // 1. Initialize Firebase Admin using local environment configuration
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const rawKey = process.env.FIREBASE_PRIVATE_KEY;

  if (!projectId || !clientEmail || !rawKey) {
    log('ERROR: Missing Firebase Admin credentials in environment.');
    log('Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY.');
    process.exit(1);
  }

  const formattedKey = rawKey.replace(/\\n/g, '\n');
  const existingApps = getApps();
  let app;
  if (existingApps.length > 0) {
    app = existingApps[0];
  } else {
    app = initializeApp({
      credential: cert({ projectId, clientEmail, privateKey: formattedKey })
    });
  }
  const db = getFirestore(app);

  log(`Initialized Firebase Admin for project: ${projectId}`);
  log(`Target UID: ${TARGET_UID}`);
  log(`Target XP: ${TARGET_XP}`);
  log(`Dry run: ${DRY_RUN}`);

  // 2. Read user document to check completed challenges
  const userSnap = await db.collection('users').doc(TARGET_UID).get();
  if (!userSnap.exists) {
    log(`ERROR: User document users/${TARGET_UID} does not exist.`);
    process.exit(1);
  }

  const userData = userSnap.data() || {};
  const completedChallenges = Array.isArray(userData.completedChallenges) ? userData.completedChallenges : [];
  const currentTotalXP = Number(userData.totalXP || 0);

  log(`Current totalXP in users/${TARGET_UID}: ${currentTotalXP}`);
  log(`Completed challenges: ${completedChallenges.length}`);

  // 3. Find a completed challenge worth exactly TARGET_XP
  const eligibleChallenges = completedChallenges
    .filter(cid => AUTHORITATIVE_CHALLENGE_XP[cid] === TARGET_XP)
    .sort();

  if (eligibleChallenges.length === 0) {
    log('ERROR: No completed challenge worth exactly 100 XP found.');
    log('Completed challenges:', completedChallenges.join(', ') || '(none)');
    log('');
    log('processXpEvent() requires the challenge to already be completed in user records.');
    log('Cannot proceed safely without bypassing validation (which is not permitted).');
    log('');
    log('To proceed, Ojas must first complete a 100 XP challenge through the normal UI.');
    process.exit(1);
  }

  const challengeId = eligibleChallenges[0];
  log(`Selected challenge: ${challengeId} (${TARGET_XP} XP)`);

  if (DRY_RUN) {
    log('');
    log('DRY RUN: Would call processXpEvent() with:');
    log(`  uid: ${TARGET_UID}`);
    log(`  payload: { eventType: "challenge", challengeId: "${challengeId}", xpDelta: ${TARGET_XP} }`);
    log('DRY RUN: No Firestore writes performed.');
    return;
  }

  // 4. Call processXpEvent - idempotency via ledgerDocId = ${uid}_${eventId}
  try {
    const result = await processXpEvent(TARGET_UID, {
      eventType: 'challenge',
      challengeId,
      xpDelta: TARGET_XP,
      reason: 'Admin one-time XP award'
    });

    log('');
    log('processXpEvent() completed:');
    log(`  duplicate: ${result.duplicate}`);
    log(`  eventId: ${result.eventId}`);
    log(`  weekId: ${result.weekId}`);
    log(`  weeklyXP: ${result.weeklyXP}`);
    log(`  totalXP: ${result.totalXP}`);

    if (result.duplicate) {
      log('No new XP awarded (idempotent duplicate - running again is safe).');
    } else {
      log(`Successfully awarded ${TARGET_XP} XP to ${TARGET_UID}.`);
    }
  } catch (err) {
    log(`ERROR: processXpEvent() failed: ${err.message}`);
    process.exit(1);
  }
}

main().catch(err => {
  log(`FATAL: ${err.message}`);
  process.exit(1);
});
