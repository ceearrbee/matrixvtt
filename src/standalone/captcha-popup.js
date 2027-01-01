/**
 * Runs the m.login.recaptcha UIA stage in the homeserver's own fallback
 * page. The page loads the CAPTCHA scripts in a separate window, so the
 * static site's CSP is not involved. The page posts "authDone" to its
 * opener when the user passes; the caller then resubmits the stage with
 * only the session.
 */

export const CAPTCHA_POPUP_BLOCKED =
  'The verification window was blocked. Allow pop-ups for this site, then press Verify again.';
export const CAPTCHA_POPUP_CLOSED =
  'The verification window was closed before it finished. Press Verify to try again.';

const POPUP_NAME = 'matrixvtt-captcha';
const POPUP_FEATURES = 'popup=yes,width=480,height=680';
const CLOSE_POLL_MS = 500;

export function captchaFallbackUrl(homeserver, session) {
  const base = homeserver.replace(/\/+$/, '');
  return `${base}/_matrix/client/v3/auth/m.login.recaptcha/fallback/web?session=${encodeURIComponent(session)}`;
}

/**
 * Open the fallback page and wait for the homeserver to say it is done.
 * Rejects with a plain-text Error when the popup is blocked or closed.
 * The popup is opened without noopener because the page needs
 * window.opener to post its answer.
 */
export function waitForCaptcha({ homeserver, session, win = window }) {
  const origin = new URL(homeserver).origin;
  const popup = win.open(captchaFallbackUrl(homeserver, session), POPUP_NAME, POPUP_FEATURES);
  if (!popup || popup.closed) {
    return Promise.reject(new Error(CAPTCHA_POPUP_BLOCKED));
  }

  return new Promise((resolve, reject) => {
    let timer = null;

    const finish = (settle) => {
      win.removeEventListener('message', onMessage);
      clearInterval(timer);
      settle();
    };

    function onMessage(event) {
      if (event.origin !== origin || event.data !== 'authDone') return;
      finish(() => {
        popup.close();
        resolve(undefined);
      });
    }

    win.addEventListener('message', onMessage);
    timer = setInterval(() => {
      if (popup.closed) finish(() => reject(new Error(CAPTCHA_POPUP_CLOSED)));
    }, CLOSE_POLL_MS);
  });
}
