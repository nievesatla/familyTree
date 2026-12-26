# Family Tree: goals and what's being built

A plain overview to share with anyone helping shape the requirements. Copy everything below the line.

---

Hey, here's what I'm building with the family tree app, so we can line up on requirements.

**The goal**
A web app where anyone can sign in, build their family tree, and connect it with the trees their relatives are building. Over time the separate trees join into one bigger picture of the family, while each person only sees the part of it that's close to them.

**What it should feel like**
You sign in with Google or Apple and you're already in your tree as "you". You add your parents, siblings, grandparents and so on, and the tree draws itself as you go. You can drag the tree around and zoom in and out, like a map. You can invite relatives to help fill it in, and when your cousin has already built their side of the family, you link the two trees at the person you share instead of typing everyone in twice.

**What's in the first version**
1. Sign in with Google or Apple. Your first sign-in creates your own tree with you already in it.
2. For each person: first and last name, an optional photo, generally where they lived, and whether they are living or deceased.
3. Relationships: parents, children and partners. Siblings and cousins are worked out from those, so nobody has to enter them.
4. An interactive tree view you can drag, zoom and click on. Clicking a person opens their details, their relatives and buttons to add a new relative.
5. Contributors: the tree owner makes an invite link. Editors can add and change people, viewers can only look. The owner can change roles or remove people.
6. Look up: search by name across your own trees, and across other families' trees that their owners have made findable. Only deceased people show up in those searches. Living people never do.
7. Linking trees: if the same person is in your tree and someone else's, you send a link request. Once an editor of the other tree accepts, both trees join at that person.

**Who you can see**
The main "My family" view is centered on you and follows these rules:
1. Blood relatives up to your third cousins (people who share your great-great-grandparents), within three generations above or below you.
2. In-laws (your partner's relatives) up to their second cousins, but only in your own generation, so your partner's siblings and cousins.
3. Your partner, and the partners of your blood relatives (like an aunt's husband), so children connect to both parents.
4. A few ancestors outside that window still appear as faded, name-only boxes when they are needed to connect people you can see. For example, the great-great-grandparents you share with a third cousin.
When you open one specific tree to edit it, you see everyone in that tree.

**How it's built**
1. The website is a React app hosted for free on GitHub Pages.
2. Accounts, data and photos live in Firebase (Google's app backend): Firebase Authentication for Google and Apple sign-in, Firestore as the database, and Firebase Storage for photos.
3. Firebase security rules decide who can read or change what, so the database itself enforces tree membership and roles, not just the website.
4. The family math (who is a second cousin once removed, who falls inside your window) is its own tested piece of code, separate from the screens.

**What's not done yet**
1. The "who you can see" rules run in the app today, not in the database. Anyone in a tree can technically read all of that tree's records. Enforcing the window on the server needs a small background job (a Cloud Function), which needs Firebase's pay-as-you-go plan.
2. Linked trees only join up in your view if you are a member of both trees. Seeing into a linked tree you are not a member of needs that same server piece.
3. Photo storage also needs Firebase's pay-as-you-go plan. The free allowance covers a family-sized app, but a card has to be on file.
4. No birth or death dates, no notifications, no merging of duplicate people, no deleting whole trees yet.

**Open questions**
1. Should your partner's parents and grandparents show as full people? As written, the in-law rule only covers your own generation, so they appear as faded connectors.
2. Should the great-great-grandparents you share with third cousins be fully visible, or stay as faded connectors outside the three-generation window?
3. Should the visibility rules apply to people you added to your own tree yourself, or only to what you see through linked trees?
4. When two trees link, should each side see the other's whole tree, or only through the cousin window?
5. Should editors change anything directly, or should some changes be suggestions the owner approves?
6. Who can find living people, if anyone? Right now nobody can through search.
7. Should look-up search all users' trees, or only trees that opted in, as now?
