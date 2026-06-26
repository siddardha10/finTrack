// ============================================================
//  OneSignal notifications.js
//  Calculates due dates and sends push via REST API
// ============================================================
import { calcInterestDue } from '../utils/loanCalculations';

const ONESIGNAL_APP_ID = import.meta.env.VITE_ONESIGNAL_APP_ID;
const REST_API_KEY    = import.meta.env.VITE_ONESIGNAL_REST_API_KEY;

// ── Date helpers ─────────────────────────────────────────────

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function diffDaysFromToday(dateStr) {
  // Build both dates using local year/month/day components to avoid
  // any timezone or string-parsing ambiguity (especially around midnight).
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const [ty, tm, td] = dateStr.split('-').map(Number);
  const targetMidnight = new Date(ty, tm - 1, td);

  // Use Math.floor — never round up so "today" stays 0, not 1
  return Math.floor((targetMidnight - todayMidnight) / 86400000);
}

/**
 * Clamp day to the last valid day of a given month/year.
 * Only called when the month is genuinely shorter than the start day.
 */
function clampDay(year, month, day) {
  const lastDay = new Date(year, month + 1, 0).getDate();
  return Math.min(day, lastDay);
}

/**
 * Compute the NEXT due date on or after today for a borrower.
 * Returns a "YYYY-MM-DD" string or null if no upcoming date.
 */
function getNextDueDate(b) {
  const startDate = b.startDate; // "YYYY-MM-DD"
  if (!startDate) return null;

  const [sy, sm, sd] = startDate.split('-').map(Number);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const freq = b.payFreq || 'monthly';

  if (freq === 'monthly' || freq === 'quarterly') {
    const monthsStep = freq === 'quarterly' ? 3 : 1;
    // Walk forward month-by-month until we reach today or beyond
    let year = sy;
    let month = sm - 1; // JS 0-indexed

    while (true) {
      const day = clampDay(year, month, sd);
      const candidate = new Date(year, month, day);
      candidate.setHours(0, 0, 0, 0);
      if (candidate >= today) {
        return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      }
      month += monthsStep;
      if (month > 11) {
        year += Math.floor(month / 12);
        month = month % 12;
      }
    }
  }

  // For interval-based freqs walk forward by days
  let intervalDays;
  if (freq === 'daily')    intervalDays = 1;
  else if (freq === 'weekly')   intervalDays = 7;
  else if (freq === 'biweekly') intervalDays = 14;
  else if (freq === 'custom')   intervalDays = Math.max(1, Number(b.customDays) || 1);
  else intervalDays = 30;

  const start = new Date(sy, sm - 1, sd);
  start.setHours(0, 0, 0, 0);
  const msGap = today - start;
  if (msGap <= 0) {
    // start date is in the future or today
    const d = new Date(start);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  const cycleMs = intervalDays * 86400000;
  const cyclePassed = Math.floor(msGap / cycleMs);
  const nextDate = new Date(start.getTime() + (cyclePassed + 1) * cycleMs);
  nextDate.setHours(0, 0, 0, 0);

  // Check if today itself is exactly a due date
  const todayMs = today.getTime() - start.getTime();
  if (todayMs % cycleMs === 0) {
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  }

  return `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}-${String(nextDate.getDate()).padStart(2, '0')}`;
}

// ── REST API sender ───────────────────────────────────────────

async function sendPushNotification({ title, body, topic, userId }) {
  if (!REST_API_KEY) {
    console.warn('OneSignal REST API key missing.');
    return;
  }

  const payload = {
    app_id: ONESIGNAL_APP_ID,
    include_aliases: { external_id: [userId] },
    target_channel: 'push',
    headings: { en: title },
    contents: { en: body },
    web_push_topic: topic,
  };

  try {
    const res = await fetch('https://onesignal.com/api/v1/notifications', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Key ${REST_API_KEY}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (data.errors) {
      console.error('[FinTrack Push] OneSignal error for', title, '→', data.errors);
    }
  } catch (err) {
    console.error('[FinTrack Push] Network error:', err);
  }
}

// ── Deduplication ─────────────────────────────────────────────

function alreadySentToday(key) {
  try {
    return localStorage.getItem(key) === todayStr();
  } catch {
    return false;
  }
}

function markSentToday(key) {
  try {
    localStorage.setItem(key, todayStr());
  } catch {
    /* ignore */
  }
}

// ── Main export ───────────────────────────────────────────────

/**
 * For each active borrower, check their next due date and send
 * push notifications as appropriate. Safe to call on every app load —
 * deduplication prevents duplicate sends.
 *
 * @param {Array}  borrowers — array from AppContext
 * @param {string} userId    — Firebase UID
 */
export async function schedulePaymentNotifications(borrowers, userId) {
  if (!Array.isArray(borrowers) || !userId) return;

  const today = todayStr();

  for (const b of borrowers) {
    if (b.status === 'completed') continue;

    // Use > 0 checks (not || truthy) so interestDueThisPeriod=0 doesn't
    // block the calcInterestDue fallback, which always computes from principal.
    const computedAmount =
      (b.interestDueThisPeriod > 0 ? b.interestDueThisPeriod :
       b.emiAmount             > 0 ? b.emiAmount             :
       calcInterestDue(b));
    const amount = (computedAmount || 0).toLocaleString('en-IN');
    const nextDue = getNextDueDate(b);
    if (!nextDue) continue;

    const diff = diffDaysFromToday(nextDue);

    if (diff === 0) {
      const key = `notif_sent_${today}_${b.id}_duetoday`;
      if (alreadySentToday(key)) continue;
      await sendPushNotification({
        title: '💰 Payment Due Today — FinTrack',
        body: `${b.name} owes ₹${amount} today (${nextDue})`,
        topic: `duetoday-${b.id}-${nextDue}`,
        userId,
      });
      markSentToday(key);
    } else if (diff === 1) {
      const key = `notif_sent_${today}_${b.id}_duetomorrow`;
      if (alreadySentToday(key)) continue;
      await sendPushNotification({
        title: '⏰ Payment Due Tomorrow — FinTrack',
        body: `${b.name} owes ₹${amount} tomorrow (${nextDue})`,
        topic: `duetomorrow-${b.id}-${nextDue}`,
        userId,
      });
      markSentToday(key);
    } else if (diff < 0 && b.status !== 'completed') {
      const overdueDays = Math.abs(diff);
      const key = `notif_sent_${today}_${b.id}_overdue`;
      if (alreadySentToday(key)) continue;
      await sendPushNotification({
        title: '🚨 Payment Overdue — FinTrack',
        body: `${b.name} is ${overdueDays} day${overdueDays === 1 ? '' : 's'} overdue (due ${nextDue})`,
        topic: `overdue-${b.id}-${nextDue}`,
        userId,
      });
      markSentToday(key);
    }
  }
}
