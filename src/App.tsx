import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthContext';
import { Shell } from './components/Shell';
import { FamilyView } from './pages/FamilyView';
import { Join } from './pages/Join';
import { Links } from './pages/Links';
import { Search } from './pages/Search';
import { SignIn } from './pages/SignIn';
import { TreeEditor } from './pages/TreeEditor';
import { TreeSettings } from './pages/TreeSettings';
import { TreesPage } from './pages/TreesPage';

// Hash routes (/#/tree/abc) so GitHub Pages never 404s on a deep link.
export function App() {
  const { user, profile, loading, error } = useAuth();
  if (loading) return <p className="pad">Loading…</p>;
  if (!user) return <SignIn />;
  if (!profile) return <p className="pad">{error ?? 'Setting up your family tree…'}</p>;
  return (
    <HashRouter>
      <Shell>
        <Routes>
          <Route path="/" element={<FamilyView />} />
          <Route path="/trees" element={<TreesPage />} />
          <Route path="/tree/:treeId" element={<TreeEditor />} />
          <Route path="/tree/:treeId/settings" element={<TreeSettings />} />
          <Route path="/join/:inviteId" element={<Join />} />
          <Route path="/search" element={<Search />} />
          <Route path="/links" element={<Links />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Shell>
    </HashRouter>
  );
}
