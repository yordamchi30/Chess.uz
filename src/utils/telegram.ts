export interface TelegramUserInfo {
  firstName: string;
  lastName?: string;
  username?: string;
  isTelegram: boolean;
}

interface TelegramWebAppLike {
  ready?: () => void;
  expand?: () => void;
  initDataUnsafe?: {
    user?: {
      first_name?: string;
      last_name?: string;
      username?: string;
    };
  };
  HapticFeedback?: {
    impactOccurred?: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    notificationOccurred?: (type: 'error' | 'success' | 'warning') => void;
  };
}

function getWebApp(): TelegramWebAppLike | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { Telegram?: { WebApp?: TelegramWebAppLike } }).Telegram?.WebApp;
}

export function initTelegramWebApp(): TelegramUserInfo {
  if (typeof window === 'undefined') {
    return { firstName: 'Siz', isTelegram: false };
  }

  const webApp = getWebApp();
  if (webApp) {
    try {
      webApp.ready?.();
      webApp.expand?.();
    } catch {
      // Ignore host errors
    }

    const user = webApp.initDataUnsafe?.user;
    if (user?.first_name) {
      return {
        firstName: user.first_name,
        lastName: user.last_name,
        username: user.username,
        isTelegram: true,
      };
    }
  }

  // Fallback: safely parse #tgWebAppData hash if launched inside Telegram WebView
  try {
    const hash = window.location.hash;
    if (hash && hash.includes('tgWebAppData=')) {
      const rawHash = hash.startsWith('#') ? hash.slice(1) : hash;
      const hashParams = new URLSearchParams(rawHash);
      const webAppData = hashParams.get('tgWebAppData');
      if (webAppData) {
        const dataParams = new URLSearchParams(webAppData);
        const userJson = dataParams.get('user');
        if (userJson) {
          const parsed = JSON.parse(userJson) as {
            first_name?: string;
            last_name?: string;
            username?: string;
          };
          if (parsed.first_name) {
            return {
              firstName: parsed.first_name,
              lastName: parsed.last_name,
              username: parsed.username,
              isTelegram: true,
            };
          }
        }
      }
    }
  } catch {
    // Malformed hash should never break the app
  }

  return { firstName: 'Siz', isTelegram: false };
}

export function triggerHaptic(kind: 'light' | 'medium' | 'success' | 'error'): void {
  const webApp = getWebApp();
  if (webApp?.HapticFeedback) {
    try {
      if (kind === 'success' || kind === 'error') {
        webApp.HapticFeedback.notificationOccurred?.(kind);
      } else {
        webApp.HapticFeedback.impactOccurred?.(kind);
      }
      return;
    } catch {
      // Fallback below
    }
  }

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    if (kind === 'light') navigator.vibrate(12);
    else if (kind === 'medium') navigator.vibrate(24);
    else if (kind === 'success') navigator.vibrate([18, 40, 24]);
    else navigator.vibrate([35, 30, 35]);
  }
}
