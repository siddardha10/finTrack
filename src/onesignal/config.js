// ============================================================
//  OneSignal config helpers
//  Uses window.OneSignalDeferred since SDK loads via CDN script
// ============================================================

/**
 * Returns a Promise that resolves with the OneSignal instance once the
 * CDN-loaded SDK is ready. Safe to call multiple times.
 */
export function waitForOneSignal() {
  return new Promise((resolve) => {
    window.OneSignalDeferred = window.OneSignalDeferred || [];
    window.OneSignalDeferred.push((OneSignal) => resolve(OneSignal));
  });
}

/**
 * Log the authenticated user in to OneSignal and tag them.
 * @param {string} userId — Firebase UID
 */
export async function initOneSignalUser(userId) {
  const OneSignal = await waitForOneSignal();
  try {
    await OneSignal.login(userId);
    await OneSignal.User.addTags({
      userId,
      app: 'fintrack',
      lastSeen: new Date().toISOString().slice(0, 10),
    });
  } catch (err) {
    console.error('OneSignal user init error:', err);
  }
}

/**
 * Prompt the browser for push notification permission.
 * @returns {Promise<boolean>} true if granted
 */
export async function requestPushPermission() {
  const OneSignal = await waitForOneSignal();
  try {
    await OneSignal.Notifications.requestPermission();
    return OneSignal.Notifications.permission;
  } catch (err) {
    console.error('Push permission error:', err);
    return false;
  }
}

/**
 * Returns current push permission state (true = granted).
 */
export async function isPushPermissionGranted() {
  const OneSignal = await waitForOneSignal();
  return OneSignal.Notifications.permission;
}

/**
 * Check if the browser supports web push notifications.
 */
export function isNotificationSupported() {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator
  );
}
