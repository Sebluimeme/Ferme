"use client";

import { useState } from "react";
import { login } from "@/lib/auth-service";
import FarmLogo from "./FarmLogo";
import styles from "./LoginPage.module.css";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(email, password);
    } catch {
      setError("Connexion impossible. Vérifiez votre adresse e-mail et votre mot de passe, puis réessayez.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className={styles.page}>
      <div className={styles.content}>
        <div className={styles.identity}>
          <FarmLogo size={56} className={styles.logo} />
          <p className={styles.eyebrow}>Espace de gestion</p>
          <h1>La Ferme Tabouche</h1>
          <p className={styles.intro}>Retrouvez vos tâches, vos animaux et les informations de la ferme.</p>
        </div>

        <form onSubmit={handleSubmit} className={styles.form} aria-busy={loading}>
          <h2>Se connecter</h2>
          {error && <p id="login-error" role="alert" className={styles.error}>{error}</p>}

          <div className={styles.field}>
            <label htmlFor="login-email">Adresse e-mail</label>
            <input id="login-email" type="email" autoComplete="username" inputMode="email"
              value={email} onChange={(event) => setEmail(event.target.value)} required
              aria-describedby={error ? "login-error" : undefined} />
          </div>

          <div className={styles.field}>
            <label htmlFor="login-password">Mot de passe</label>
            <input id="login-password" type="password" autoComplete="current-password"
              value={password} onChange={(event) => setPassword(event.target.value)} required
              aria-describedby={error ? "login-error" : undefined} />
          </div>

          <button type="submit" disabled={loading} className={styles.submit}>
            {loading ? "Connexion en cours…" : "Se connecter"}
          </button>
        </form>
      </div>
    </main>
  );
}
