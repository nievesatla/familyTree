# Family Tree: goals and what's being built

A plain overview to share with anyone helping shape the requirements. Copy everything below the line.

---

Hey, here's what I'm building with the family tree app, so we can line up on requirements.

**The goal**
A web app where anyone can sign in, build their family tree, and connect it with the trees their relatives are building. Connected trees become one family, and everyone sees the part of that family that's close to them, under one set of visibility rules.

**What it should feel like**
You sign in with Google or Apple and you're already in your tree as "you". You add your parents, siblings, grandparents and so on, and the tree draws itself as you go. You can drag the tree around and zoom in and out, like a map. You can invite relatives to help fill it in, and when your cousin has already built their side of the family, you link the two trees at the person you share instead of typing everyone in twice.

**What's in the first version**
1. Sign in with Google or Apple. Your first sign-in creates your own tree with you already in it.
2. For each person: first and last name, an optional photo, generally where they lived, and whether they are living or deceased.
3. Relationships: parents, children and partners. Siblings and cousins are worked out from those, so nobody has to enter them.
4. An interactive tree view you can drag, zoom and click on. Clicking a person opens their details, their relatives and buttons to add a new relative.
5. Contributors: a tree owner makes an invite link. Editors add and change people directly, with no approval step. Viewers can only look.
6. Linking trees: if the same person is in two trees, an editor sends a link request and an editor of the other tree accepts. The trees are then joined for data, and the same visibility rules cover the joined family.
7. Built for iPhone and iPad first: drag and pinch on the tree, finger-sized buttons, details in a bottom sheet on phones and beside the tree on iPad, and it can be added to the home screen to open full screen like an app.
8. A test mode with no sign-in: a sample family kept in the browser, with a few demo people you can switch between to see each person's view.
There is no search in this version.

**Who you can see**
One set of rules, applied to everyone, centered on you:
1. Blood relatives up to your third cousins (people who share your great-great-grandparents), within three generations above or below you.
2. In-laws (your partner's relatives): your partner's parents and grandparents, and their relatives up to second cousins in your own generation (siblings and cousins).
3. Your partner, and the partners of your blood relatives (like an aunt's husband), so children connect to both parents.
4. People outside the window are not shown. The one exception is a faded, name-only box when someone outside the window is needed to draw the line to someone inside it, for example the great-great-grandparents you share with a third cousin.
5. You can only edit people inside your window, and only in trees where you're an editor.
6. Trees that aren't connected can't see each other at all.

**How in-laws look**
Anyone who married into your family is drawn so you can tell at a glance they aren't blood family:
1. Who counts: your spouse or partner, your partner's relatives (parents, grandparents, siblings, cousins), and the partners of your blood relatives (like an aunt's husband).
2. Their card has a warm tan background, a dashed brown border and a dashed brown ring around the photo, plus a brown "IN-LAW" badge on the corner. Their relationship line ("Spouse / partner", "Parent-in-law", "1st cousin-in-law") is brown too.
3. Blood relatives keep a white card with a solid green border and a solid green photo ring. You have the thickest green border.
4. Spouses are joined by a solid double brown line with two linked rings in the middle. It is never a parent line.
5. Each family's line goes from the middle of the parents straight to their own children, on its own level, so a spouse never looks like the child of their partner's parents. The line down to an in-law from their own parents is dashed brown.
6. A legend in the corner of the tree explains the colors.

**How it's built**
1. The website is a React app hosted for free on GitHub Pages.
2. Accounts, data and photos live in Firebase (Google's app backend): Firebase Authentication for Google and Apple sign-in, Firestore as the database, and Firebase Storage for photos.
3. Firebase security rules decide who can read or change what, so the database itself enforces tree membership and roles, not just the website.
4. The family math (who is a second cousin once removed, who falls inside your window) is its own tested piece of code, separate from the screens.

**What's not done yet**
1. The visibility window is applied by the app. The database still lets any member of a tree read that whole tree. Making the database enforce the window needs a small background job (a Cloud Function), which needs Firebase's pay-as-you-go plan.
2. For the same reason, a linked tree only shows up in your view if you're a member of it, for example through an invite.
3. Photo storage needs Firebase's pay-as-you-go plan. The free allowance covers a family-sized app, but a card has to be on file.
4. No search, birth or death dates, notifications, merging of duplicate people, or deleting whole trees yet.

**Open questions**
1. Should your partner's aunts and uncles show? Right now they're faded connectors, because the in-law rule covers your generation plus your partner's parents and grandparents.
2. Should the faded connector boxes show a name at all, or be blank shapes?
3. Should joining a linked tree need an invite, or should accepting a link be enough to see into it once the server-side rules exist?
