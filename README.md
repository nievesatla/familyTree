# familyTree

Web app to build your family tree, invite relatives to contribute, and link your tree with theirs. React + Vite on GitHub Pages, Firebase for sign-in (Google, Apple), data (Firestore) and photos (Storage).

For a plain-language overview of the goals and the first version, see [docs/overview.md](docs/overview.md).

## Try it now (test mode, no sign-in)

```sh
npm install
npm run dev
```

Open the address it prints (http://localhost:5173/). With no Firebase settings the app runs in **test mode**: no sign-in, a sample family stored in your browser, and a "Viewing as" picker in the yellow bar to switch between demo people (Jordan, his partner Maya, and his third cousin Nora) and see each person's view. "Reset sample data" puts the sample family back.

The GitHub Pages build also runs in test mode until the Firebase variables below are set.

### On your iPhone or iPad

- **Same Wi-Fi:** run `npm run dev:phone` on your computer. It prints a "Network" address like `http://192.168.1.20:5173/`; open that in Safari on the phone or iPad.
- **Online:** once this is merged to `main` and Pages is set up (step 8 below), open `https://nievesatla.github.io/familyTree/` (capital T: GitHub Pages addresses are case-sensitive and follow the repo name).
- **Home screen:** in Safari, tap Share, then Add to Home Screen. It opens full screen with its own icon, like an app.

On phones, people open in a bottom sheet (tap or swipe its handle up for more, down to close) and the menu moves to a bottom tab bar. On iPad, details open beside the tree. Drag to move, pinch to zoom, double tap to zoom in.

## Run it with real sign-in

Fill in `.env.local` from `.env.example` with your Firebase web config, then `npm run dev`. Test mode turns off by itself once the values are present (or force it with `VITE_TEST_MODE=true`).

Without a Firebase project you can also run against the local emulators (needs Java 21+):

```sh
npm run emulators            # in one terminal
VITE_USE_EMULATORS=true npm run dev
```

## Tests

```sh
npm test                     # family logic, test-mode data, and a whole-app smoke test
npm run test:rules           # Firestore security rules, in the emulator (Java 21+)
npm run build                # typecheck and production build
```

## Turning on real sign-in (one-time setup, only the project owner can do these)

Status (Dec 29): Firebase project, Firestore, Storage, Google sign-in, the authorized domain, the security rules and the six repo variables are set up. Apple sign-in (step 5) is set up and the `VITE_APPLE_SIGN_IN` variable is on, so the Apple button shows on the live site. Each deploy's "Report whether Firebase settings are present" step says whether the build found the settings.

1. **Create a Firebase project** at https://console.firebase.google.com and add a Web app. Copy its config values into `.env.local` (local) and into the repo's Actions variables (for the deployed site): Settings > Secrets and variables > Actions > Variables, names `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`.
2. **Firestore:** Build > Firestore Database > Create database (production mode).
3. **Storage (photos):** Build > Storage > Get started. New Storage buckets need the pay-as-you-go (Blaze) plan; the free allowance still applies.
4. **Google sign-in:** Authentication > Sign-in method > Google > Enable.
5. **Apple sign-in:** needs an Apple Developer Program membership. The "Continue with Apple" button stays hidden until the last step.
   - In Apple Developer > Certificates, Identifiers & Profiles > Identifiers: make sure the App ID you'll use as the primary one has Sign in with Apple ticked, then create a Services ID (for example `com.yourname.familytree.web`), enable Sign in with Apple on it, and under Configure add the domain `<project>.firebaseapp.com` and the return URL `https://<project>.firebaseapp.com/__/auth/handler`.
   - Under Keys: create a key with Sign in with Apple enabled, download the `.p8` file (Apple lets you download it once), and note its Key ID and your Team ID (top right of the developer site).
   - In Firebase: Authentication > Sign-in method > Add new provider > Apple > Enable. Paste the Services ID, then under OAuth code flow configuration the Team ID, Key ID and the whole contents of the `.p8` file.
   - Turn the button on: add a repo Actions variable `VITE_APPLE_SIGN_IN` with the value `true`, then re-run the latest deploy (or push to `main`).
6. **Authorized domains:** Authentication > Settings > Authorized domains > add `nievesatla.github.io`.
7. **Deploy rules and indexes:**
   ```sh
   npx firebase-tools login
   npx firebase-tools use --add          # pick your project
   npx firebase-tools deploy --only firestore:rules,firestore:indexes,storage
   ```
8. **GitHub Pages:** repo Settings > Pages > Source: GitHub Actions. Pushing to `main` runs the tests and deploys to `https://<your-github-username>.github.io/<repo-name>/`, for this repo `https://nievesatla.github.io/familyTree/`. The build uses relative paths, so it also works on a custom domain without changes.

### Signing in on iPhone

iPhone Safari keeps each site's storage separate. Firebase's sign-in helper lives on `<project>.firebaseapp.com`, a different site from `nievesatla.github.io`, so the app signs in with a popup, which works in Safari. A site opened from the Home Screen icon has no real popups, so there the sign-in page says to open Safari instead. If the popup is blocked, the app falls back to a full-page redirect.

To make sign-in work from the Home Screen icon too, also serve the site from Firebase Hosting at `https://<project-id>.web.app`. There the helper is on the same site as the app, so the app uses a redirect, which works everywhere. The workflow deploys that copy automatically once these are done:

1. **Service account:** in Google Cloud console > IAM & Admin > Service accounts (pick the Firebase project), create one with the roles Firebase Hosting Admin, Firebase Authentication Admin, API Keys Viewer and Cloud Run Viewer. Under Keys, add a JSON key.
2. **Repo secret:** Settings > Secrets and variables > Actions > Secrets > New repository secret, named `FIREBASE_SERVICE_ACCOUNT`, with the whole JSON file as its value.
3. **Google redirect address:** Google Cloud console > APIs & Services > Credentials > the "Web client (auto created by Google Service)" > Authorized redirect URIs > add `https://<project-id>.web.app/__/auth/handler`.
4. **Apple (later):** add the same `.../__/auth/handler` address and the `web.app` domain to the Apple Services ID.

`<project-id>.web.app` is on Firebase's authorized domains by default. Pushing to `main` then deploys both copies; add the `web.app` address to the Home Screen.

### Where people lived

The place box only takes real places, picked from suggestions as you type. They come from OpenStreetMap through the free Photon service (`photon.komoot.io`, no key needed), and each is saved as `City, Country`, `State, Country` or `City, State, Country` (the state is included for the United States, Canada, Mexico, Brazil, Australia and India). The app also checks the shape and that the last part is a real country, using the country names built into the browser, so a place typed by hand can't be saved.

## How it's put together

- `src/lib/` is the pure, tested logic: `graph.ts` merges trees into one family graph (linked records and your own records become one person), `kinship.ts` works out who you can see and what they are to you, `layout.ts` places people in generation rows.
- `src/data/` holds the two backends behind one interface (`backend.ts`): Firestore (`firestoreBackend.ts`, `hooks.ts`) and test mode (`localBackend.ts`, with the sample family).
- `src/components/TreeCanvas.tsx` is the draggable, zoomable SVG tree.
- `firestore.rules` and `storage.rules` enforce membership and roles; `rules-tests/` checks them.

### Data model

```
users/{uid}                         profile, home tree, your person record
trees/{treeId}                      name, ownerId
trees/{treeId}/members/{uid}        role: owner | editor | viewer
trees/{treeId}/people/{personId}    firstName, lastName, livedIn, isLiving, photoUrl, linkedUid
trees/{treeId}/relationships/{id}   type: parent (fromId is parent of toId) | partner
invites/{inviteId}                  treeId, role, expiresAt (the random id is the secret)
personLinks/{id}                    "same person" link between two trees: pending | accepted | declined
```

### Visibility rules

One set of rules for everyone, counted from you through common ancestors. They decide what you see and which people you can edit (editing also needs an editor role on that person's tree):

- Blood relatives up to third cousins (common ancestor up to 4 levels up), within 3 generations above or below you.
- In-laws: your partner's parents and grandparents, and your partner's blood relatives up to second cousins in your generation.
- Your partner(s), and partners of visible blood relatives.
- Ancestors outside the window that connect visible people show as faded name-only "connectors" that can't be opened or edited.
- Trees that aren't linked can't see each other. Linked trees are one family under the same rules.

In-laws (anyone who married in: your partner, your partner's relatives, your relatives' partners; `isMarriedIn` in `src/lib/kinship.ts`) get a tan card, dashed brown border and photo ring, and an IN-LAW badge. Spouses are joined by a double line with a ring marker, and each family's parent line runs on its own level so it can't be mistaken for another family's. See docs/overview.md, "How in-laws look".

The numbers live in `DEFAULT_RULES` in `src/lib/kinship.ts`. These rules are applied in the app; the database only enforces tree membership and roles for now (see docs/overview.md).
