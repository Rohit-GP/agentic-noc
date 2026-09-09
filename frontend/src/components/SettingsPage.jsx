import { useEffect, useState } from "react";
import { getUsers, updateMyProfile, updateUserRole } from "../api/api";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function EditProfile({ user, onProfileUpdated, onCredentialsChanged, onUnauthorized }) {
  const [name, setName] = useState(user?.name || "");
  const [email, setEmail] = useState(user?.email || "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(user?.name || "");
    setEmail(user?.email || "");
  }, [user]);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName) return setError("Username is required.");
    if (!emailPattern.test(trimmedEmail)) return setError("Enter a valid email address.");
    if (password && password.length < 8) return setError("Password must be at least 8 characters.");
    if (password !== confirmPassword) return setError("Passwords do not match.");
    setSaving(true);
    try {
      const updated = await updateMyProfile(trimmedName, trimmedEmail, password);
      if (trimmedEmail !== user.email || password) {
        onCredentialsChanged();
        return;
      }
      onProfileUpdated(updated);
      setSuccess("Profile updated successfully.");
    } catch (err) {
      if (err.status === 401) onUnauthorized();
      else setError(err.message || "Could not update profile.");
    } finally {
      setSaving(false);
    }
  }

  return <section className="settings-panel">
    <div className="page-heading"><div><h1>Edit Profile</h1><p>Update your account details. Leave the password blank to keep it unchanged.</p></div></div>
    <form className="settings-form" onSubmit={submit}>
      <label>Username<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="username" /></label>
      <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
      <label>New password <span className="field-optional">(optional)</span><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength="8" autoComplete="new-password" /></label>
      <label>Confirm new password<input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} disabled={!password} autoComplete="new-password" /></label>
      {error && <div className="login-error" role="alert">{error}</div>}
      {success && <div className="login-info" role="status">{success}</div>}
      <button className="primary-button" type="submit" disabled={saving}>{saving ? "Saving..." : "Save changes"}</button>
    </form>
  </section>;
}

function ViewUsers({ currentUser, onUnauthorized }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingId, setSavingId] = useState(null);

  useEffect(() => {
    getUsers().then(setUsers).catch((err) => {
      if (err.status === 401) onUnauthorized();
      else setError(err.message || "Could not load users.");
    }).finally(() => setLoading(false));
  }, [onUnauthorized]);

  async function changeRole(user, role) {
    if (user.user_id === currentUser.user_id || role === user.role) return;
    setSavingId(user.user_id);
    setError("");
    try {
      const updated = await updateUserRole(user.user_id, role);
      setUsers((items) => items.map((item) => item.user_id === updated.user_id ? updated : item));
    } catch (err) {
      if (err.status === 401) onUnauthorized();
      else setError(err.message || "Could not update user role.");
    } finally {
      setSavingId(null);
    }
  }

  return <section className="settings-panel">
    <div className="page-heading"><div><h1>View Users</h1><p>Manage access roles. Account details can only be changed by their owner.</p></div></div>
    {error && <div className="login-error" role="alert">{error}</div>}
    {loading ? <div className="loading-state">Loading users...</div> : <div className="users-table-wrap"><table className="users-table"><thead><tr><th>Username</th><th>Email</th><th>Role</th><th>Created</th></tr></thead><tbody>{users.map((user) => {
      const isSelf = user.user_id === currentUser.user_id;
      return <tr key={user.user_id}><td>{user.name}{isSelf && <span className="self-badge">You</span>}</td><td>{user.email}</td><td><select aria-label={`Role for ${user.name}`} value={user.role} disabled={isSelf || savingId === user.user_id} onChange={(e) => changeRole(user, e.target.value)}><option value="USER">User</option><option value="ADMIN">Admin</option></select></td><td>{new Date(user.created_at).toLocaleDateString()}</td></tr>;
    })}</tbody></table></div>}
  </section>;
}

export default function SettingsPage({ path, user, onNavigate, onLogout, onProfileUpdated, onCredentialsChanged, onUnauthorized }) {
  const admin = user?.role === "ADMIN";
  const viewingUsers = path === "/settings/users" && admin;
  return <div className="page-content settings-page">
    <div className="settings-layout">
      <nav className="settings-nav" aria-label="Settings navigation">
        <button className={!viewingUsers ? "active" : ""} onClick={() => onNavigate("/settings")}>Edit Profile</button>
        {admin && <button className={viewingUsers ? "active" : ""} onClick={() => onNavigate("/settings/users")}>View Users</button>}
        <button className="settings-logout" onClick={onLogout}>Logout</button>
      </nav>
      {viewingUsers ? <ViewUsers currentUser={user} onUnauthorized={onUnauthorized} /> : <EditProfile user={user} onProfileUpdated={onProfileUpdated} onCredentialsChanged={onCredentialsChanged} onUnauthorized={onUnauthorized} />}
    </div>
  </div>;
}
