import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

export function Shell({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  return (
    <div className="shell">
      <header className="topbar">
        <NavLink to="/" className="brand">
          🌳 Family Tree
        </NavLink>
        <nav>
          <NavLink to="/" end>
            My family
          </NavLink>
          <NavLink to="/trees">Trees</NavLink>
          <NavLink to="/search">Look up</NavLink>
          <NavLink to="/links">Link requests</NavLink>
        </nav>
        <div className="me">
          {user?.photoURL ? <img src={user.photoURL} alt="" /> : null}
          <span>{user?.displayName}</span>
          <button onClick={signOut}>Sign out</button>
        </div>
      </header>
      <main>{children}</main>
    </div>
  );
}
