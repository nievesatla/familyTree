export function NotConfigured() {
  return (
    <div className="center-page">
      <div className="card">
        <h1>Almost there</h1>
        <p>
          This build has no Firebase settings yet. Copy <code>.env.example</code> to <code>.env.local</code> and fill in
          the values from your Firebase project, or set them as repository variables for the GitHub Pages build. The
          README walks through it.
        </p>
      </div>
    </div>
  );
}
