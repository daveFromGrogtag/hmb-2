import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';

export default function AuthGate({ children }) {
  const [state, setState] = useState({ loading: true, user: null, authorized: false });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  useEffect(() => onAuthStateChanged(auth, async user => {
    if (!user) return setState({ loading: false, user: null, authorized: false });
    const allowed = await getDoc(doc(db, 'authorizedUsers', user.uid));
    setState({ loading: false, user, authorized: allowed.exists() && allowed.data().active !== false });
  }), []);

  async function login(e) {
    e.preventDefault(); setError('');
    try { await signInWithEmailAndPassword(auth, email, password); }
    catch (err) { setError(err.message); }
  }

  if (state.loading) return <main className="center-card">Loading…</main>;
  if (!state.user) return <main className="center-card"><form className="card login" onSubmit={login}><h1>Print Job Manager</h1><p>Authorized users only.</p><label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required /></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required /></label>{error && <p className="error">{error}</p>}<button>Sign In</button></form></main>;
  if (!state.authorized) return <main className="center-card"><div className="card"><h1>Access denied</h1><p>Your Firebase account is not in the authorizedUsers collection.</p><button onClick={()=>signOut(auth)}>Sign Out</button></div></main>;

  return <>{children}<div className="user-chip">{state.user.email} · <button className="link-button" onClick={()=>signOut(auth)}>Sign out</button></div></>;
}
