(async function () {
  const app = document.getElementById('login-app');

  let status = { needs_setup: false };
  try {
    const res = await fetch('/api/admin/setup-status');
    status = await res.json();
  } catch (e) {}

  if (status.needs_setup) renderSetup();
  else renderLogin();

  function renderLogin() {
    app.innerHTML = `
      <h1>Admin Login</h1>
      <p class="muted">Only the website administrator can log in. There is no public registration.</p>
      <form id="login-form">
        <label>Username
          <input name="username" autocomplete="username" required>
        </label>
        <label>Password
          <input name="password" type="password" autocomplete="current-password" required>
        </label>
        <button class="btn btn-primary" type="submit">Login</button>
        <p class="error" id="err"></p>
      </form>`;

    document.getElementById('login-form').addEventListener('submit', async e => {
      e.preventDefault();
      const f = e.target;
      const err = document.getElementById('err');
      err.textContent = '';

      try {
        const res = await fetch('/api/admin/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            username: f.username.value,
            password: f.password.value
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Login failed');
        location.href = '/admin';
      } catch (ex) {
        err.textContent = ex.message;
      }
    });
  }

  function renderSetup() {
    app.innerHTML = `
      <h1>Initial Admin Setup</h1>
      <p class="muted">Create the only administrator account. This works once and requires the setup secret from Worker secrets.</p>
      <form id="setup-form">
        <label>Username
          <input name="username" required>
        </label>
        <label>Password (min 8 chars)
          <input name="password" type="password" minlength="8" required>
        </label>
        <label>Setup Secret
          <input name="setup_secret" type="password" required>
        </label>
        <button class="btn btn-primary" type="submit">Create Admin</button>
        <p class="error" id="err"></p>
      </form>`;

    document.getElementById('setup-form').addEventListener('submit', async e => {
      e.preventDefault();
      const f = e.target;
      const err = document.getElementById('err');
      err.textContent = '';

      try {
        const res = await fetch('/api/admin/setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: f.username.value,
            password: f.password.value,
            setup_secret: f.setup_secret.value
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Setup failed');
        alert('Admin created. Please log in.');
        renderLogin();
      } catch (ex) {
        err.textContent = ex.message;
      }
    });
  }
})();
