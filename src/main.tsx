import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { AuthProvider } from './auth/AuthContext';
import { isConfigured } from './firebase';
import { NotConfigured } from './pages/NotConfigured';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isConfigured ? (
      <AuthProvider>
        <App />
      </AuthProvider>
    ) : (
      <NotConfigured />
    )}
  </StrictMode>,
);
