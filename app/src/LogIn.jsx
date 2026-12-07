import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { liveBackend, supabase } from "./supabaseClient";
import { useAuth } from "./auth/AuthContext";
import AuthContinue from "./auth/AuthContinue";
import AccountStatus from "./auth/AccountStatus";
import { authLink } from "./auth/destinations";

export default function LogIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [search] = useSearchParams();
  const next = search.get("next");

  async function handleLogIn(event) {
    event.preventDefault();
    if (!supabase) {
      setMessage(
        "Login is unavailable. Please check the local Supabase configuration.",
      );
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const response = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (response.error) {
        setMessage(response.error.message);
        return;
      }
      navigate(authLink("/auth/continue", next), { replace: true });
    } catch {
      setMessage("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  if (!busy && !message && user) return <AuthContinue />;
  if (!busy && loading) return <AccountStatus />;
  return (
    <div className="page">
      <p className="eyebrow">Account access</p>
      <h1>Log in</h1>
      {!supabase && (
        <p className="demo-notice">
          {liveBackend ? "Login is unavailable." : "Live login is offline. Explore with a demo account."}
        </p>
      )}
      <form className="card auth-form" onSubmit={handleLogIn}>
        <label>
          Email
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>
        <label>
          Password
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </label>
        <button disabled={busy || !supabase}>
          {busy ? "Logging in…" : "Log in"}
        </button>
        <p role="alert">{message}</p>
        {!liveBackend && (
          <div className="button-row">
            <Link className="button secondary" to="/preview/guest">
              Guest demo
            </Link>
            <Link className="button secondary" to="/preview/staff">
              Staff demo
            </Link>
          </div>
        )}
        <Link to={authLink("/signUp", next)}>Create an account</Link>
      </form>
    </div>
  );
}
