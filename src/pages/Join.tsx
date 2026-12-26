import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { acceptInvite, getInvite } from '../data/api';
import { useFamilyData } from '../data/useFamilyData';
import type { Invite } from '../lib/types';

export function Join() {
  const { inviteId = '' } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [invite, setInvite] = useState<Invite | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const { roles, loading } = useFamilyData();

  useEffect(() => {
    getInvite(inviteId).then(setInvite, (e) => setError(String(e)));
  }, [inviteId]);

  if (error) return <p className="pad error">{error}</p>;
  if (invite === undefined) return <p className="pad">Checking your invite…</p>;
  if (invite && !loading && roles.has(invite.treeId)) {
    return (
      <p className="pad">
        You're already in {invite.treeName}. <a href={`#/tree/${invite.treeId}`}>Open it</a>
      </p>
    );
  }
  if (invite === null || invite.expiresAt.toMillis() < Date.now()) {
    return <p className="pad">This invite link has expired or was revoked. Ask for a new one.</p>;
  }

  return (
    <div className="center-page">
      <div className="card">
        <h2>Join {invite.treeName}</h2>
        <p>
          You've been invited as {invite.role === 'editor' ? 'an editor, so you can add and change people' : 'a viewer'}.
        </p>
        <button
          className="primary"
          onClick={async () => {
            if (!user) return;
            try {
              await acceptInvite(invite, user);
              navigate(`/tree/${invite.treeId}`);
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e));
            }
          }}
        >
          Join tree
        </button>
      </div>
    </div>
  );
}
