import React from 'react';
import AuthGate from './AuthGate';
import Nav from './Nav';

export default function Layout({ children }) {
  return (
    <AuthGate>
      <div className="app-shell">
        <Nav />
        <main className="app-container">{children}</main>
      </div>
    </AuthGate>
  );
}
