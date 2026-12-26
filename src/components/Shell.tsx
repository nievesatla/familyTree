import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { resetTestData, switchTestUser, useTestUsers } from '../data/localBackend';
import { isTestMode } from '../firebase';

function TestModeBar() {
  const { currentUid, users } = useTestUsers();
  return (
    <div className="test-bar">
      <span>
        Test mode: no sign-in, and changes stay in this browser.
      </span>
      <label className="inline">
        Viewing as
        <select value={currentUid} onChange={(e) => switchTestUser(e.target.value)}>
          {users.map((u) => (
            <option key={u.uid} value={u.uid}>
              {u.displayName}
            </option>
          ))}
        </select>
      </label>
      <button
        onClick={() => {
          if (confirm('Put the sample family back and drop your changes?')) resetTestData();
        }}
      >
        Reset sample data
      </button>
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  return (
    <div className="shell">
      {isTestMode ? <TestModeBar /> : null}
      <header className="topbar">
        <NavLink to="/" className="brand">
          🌳 Family Tree
        </NavLink>
        <nav>
          <NavLink to="/" end>
            My family
          </NavLink>
          <NavLink to="/trees">Trees and sharing</NavLink>
          <NavLink to="/links">Link requests</NavLink>
        </nav>
        <div className="me">
          {user?.photoURL ? <img src={user.photoURL} alt="" /> : null}
          <span>{user?.displayName}</span>
          {isTestMode ? null : <button onClick={signOut}>Sign out</button>}
        </div>
      </header>
      <main>{children}</main>
    </div>
  );
}
