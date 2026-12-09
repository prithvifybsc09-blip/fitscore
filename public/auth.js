async function fetchMe() {
  const res = await fetch('/api/me');
  if (!res.ok) return null;
  return res.json();
}

// Redirects to login.html if not signed in. Returns the user object if signed in.
async function requireLogin() {
  const me = await fetchMe();
  if (!me) {
    window.location.href = 'login.html';
    return null;
  }
  return me;
}

async function logout() {
  await fetch('/api/logout', { method: 'POST' });
  window.location.href = 'login.html';
}

function wireNav(user) {
  const nameEl = document.getElementById('navUserName');
  const logoutBtn = document.getElementById('navLogout');
  if (nameEl && user) nameEl.textContent = user.name;
  if (logoutBtn) logoutBtn.addEventListener('click', logout);
}
