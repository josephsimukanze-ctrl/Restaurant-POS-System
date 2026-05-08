// Per-device "Strict Logout Mode" — when ON, certain user-completion actions
// (Send Order, Add Items, Print Bill, Confirm Payment, Check-In) end with the
// user signed out and returned to the Login screen. Useful for shared front
// desk / cashier PCs where multiple staff use the same machine.
//
// Stored in localStorage so it never syncs to other devices.

const STORAGE_KEY = 'strict_logout_enabled';
const EVT         = 'strict-logout-changed';

export const isStrictLogoutEnabled = () => localStorage.getItem(STORAGE_KEY) === '1';

export const setStrictLogoutEnabled = (on) => {
  localStorage.setItem(STORAGE_KEY, on ? '1' : '0');
  window.dispatchEvent(new Event(EVT));
};

export const STRICT_LOGOUT_EVT = EVT;
