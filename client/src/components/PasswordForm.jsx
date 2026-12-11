import { useState } from 'react';
import { api } from '../api/client.js';

export default function PasswordForm() {
  const [message, setMessage] = useState({});

  async function handleSubmit(event) {
    event.preventDefault();
    const form = event.target;
    setMessage({});
    try {
      await api('/auth/password', { method: 'POST', body: Object.fromEntries(new FormData(form)) });
      form.reset();
      setMessage({ success: 'Password changed. Other devices have been signed out.' });
    } catch (err) {
      setMessage({ error: err.message });
    }
  }

  return (
    <details className="card">
      <summary>Change password</summary>
      <form className="stack" onSubmit={handleSubmit}>
        <label>
          Current password
          <input name="currentPassword" type="password" required maxLength={72} autoComplete="current-password" />
        </label>
        <label>
          New password
          <input name="newPassword" type="password" required minLength={8} maxLength={72} autoComplete="new-password" />
        </label>
        <button>Update password</button>
      </form>
      {message.error && <p className="error" role="alert">{message.error}</p>}
      {message.success && <p className="success" role="status">{message.success}</p>}
    </details>
  );
}
