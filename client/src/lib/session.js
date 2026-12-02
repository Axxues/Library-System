// The sidebar/profile already store the signed-in user here. Reading it in one
// place keeps role checks consistent across pages; the server still enforces
// every admin action.
export function readStaff() {
  try {
    return JSON.parse(localStorage.getItem('staff')) || {};
  } catch {
    return {};
  }
}

export function isAdmin() {
  return readStaff().role === 'admin';
}
