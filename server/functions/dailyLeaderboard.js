/**
 * PhysiX — Daily Leaderboard Processing Cloud Function
 *
 * Scheduled wrapper for Firebase Cloud Functions v2. Core processing logic lives
 * in server/services/dailyLeaderboardProcessor.js so Express and Vercel do not
 * depend on firebase-functions at runtime.
 */

import { onSchedule } from "firebase-functions/v2/scheduler";
import {
  LEADERBOARD_DAILY_COLLECTIONS,
  processDailyLeaderboard,
  processDailyLeaderboardHttp,
  getDailyPeriodId,
  getPreviousDailyPeriodId
} from "../services/dailyLeaderboardProcessor.js";

// Cloud Function: Scheduled to run daily at 12:00 AM Asia/Kolkata
export const dailyLeaderboardProcessor = onSchedule({
  schedule: "0 0 * * *",
  timeZone: "Asia/Kolkata",
  region: "asia-south1",
  maxInstances: 1,
  retryConfig: {
    maxAttempts: 3,
    minBackoffSeconds: 60,
    maxBackoffSeconds: 300
  }
}, async () => {
  try {
    const result = await processDailyLeaderboard();
    console.log(`[Daily Leaderboard] Scheduled function completed:`, result);
    return result;
  } catch (error) {
    console.error(`[Daily Leaderboard] Scheduled function failed:`, error);
    throw error;
  }
});

export {
  LEADERBOARD_DAILY_COLLECTIONS,
  processDailyLeaderboard,
  processDailyLeaderboardHttp,
  getDailyPeriodId,
  getPreviousDailyPeriodId
};
