import React from 'react';
import AuthGate from './AuthGate';
import Nav from './Nav';

export default function Layout({ children, commands }) {
  return (
    <AuthGate>
      <div className="app-shell">
        <Nav commands={commands} />
        <main className="app-container">{children}</main>
      </div>
    </AuthGate>
  );
}
