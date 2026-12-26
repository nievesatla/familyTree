import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { fullName } from '../data/backend';
import { api, useFamilyData } from '../data/useFamilyData';
import type { Invite } from '../lib/types';

export function Join() {
  const { inviteId = '' } = useParams();
  const { user } = useAuth();
  const data = useFamilyData();
  const [invite, setInvite] = useState<Invite | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [claimed, setClaimed] = useState(false);

  useEffect(() => {
    api.getInvite(inviteId).then(setInvite, (e) => setError(String(e)));
  }, [inviteId]);

  if (error) return <p className="pad error">{error}</p>;
  if (invite === undefined || data.loading) return <p className="pad">Checking your invite…</p>;
  if (!user) return null;

  const joined = data.roles.has(invite?.treeId ?? '');
  if (!joined && (invite === null || invite.expiresAtMs < Date.now())) {
    return <p className="pad">This invite link has expired or was revoked. Ask for a new one.</p>;
  }
  if (!invite) return null;

  if (joined) {
    // Joining connects your view to the tree once one of its records is you.
    const treePeople = data.people.filter((p) => p.treeId === invite.treeId);
    const alreadyYou = treePeople.some((p) => p.linkedUid === user.uid);
    const unclaimed = treePeople.filter((p) => !p.linkedUid);
    return (
      <div className="pad page">
        <h2>You're in {invite.treeName}</h2>
        {alreadyYou || claimed ? (
          <p>
            You're connected. <Link to="/">See your family</Link>
          </p>
        ) : (
          <>
            <p>Are you already in this tree? Pick yourself so the tree joins up with yours.</p>
            <ul className="claim-list">
              {unclaimed.map((p) => (
                <li key={p.id}>
                  <button
                    onClick={() =>
                      api
                        .claimPerson(p.treeId, p.id, user.uid)
                        .then(() => setClaimed(true))
                        .catch((e) => setError(e instanceof Error ? e.message : String(e)))
                    }
                  >
                    I'm {fullName(p)}
                  </button>
                </li>
              ))}
            </ul>
            <p className="muted">
              Not listed? Someone with edit access can add you, or you can link one of your relatives to the same person in
              this tree from "My family". <Link to="/">Skip for now</Link>
            </p>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="center-page">
      <div className="card">
        <h2>Join {invite.treeName}</h2>
        <p>You've been invited as {invite.role === 'editor' ? 'an editor, so you can add and change people' : 'a viewer'}.</p>
        <button
          className="primary"
          onClick={() => api.acceptInvite(invite, user).catch((e) => setError(e instanceof Error ? e.message : String(e)))}
        >
          Join tree
        </button>
      </div>
    </div>
  );
}
