# Publishing STUDIÉ in the Microsoft Store

People who install from the Store don't get the "unknown publisher" warning, because [Microsoft signs Store packages itself](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options), for free.

## 1. Create a developer account (you)

1. Go to [storedeveloper.microsoft.com](https://storedeveloper.microsoft.com) and choose **Get started for free**. Other sign-up pages lead to an older process.
2. Choose **Individual developer** and sign in with a personal Microsoft account.
3. Check that your country is offered. **It can't be changed later.**
4. Verify your identity with a government-issued ID and a selfie.

An individual account is for personal and hobby projects, and can't be turned into a company account later.

## 2. Reserve the name (you)

1. In [Partner Center](https://aka.ms/submitwindowsapp), choose **New product**, then **MSIX or PWA app**.
2. Enter `STUDIÉ` and check that it's available. If it's taken, choose a longer name, such as `STUDIÉ Student Planner`.
3. Open **Product identity** and copy these three values:
   - `Package/Identity/Name`
   - `Package/Identity/Publisher` (starts with `CN=`)
   - `Package/Properties/PublisherDisplayName`

These are public identifiers, not passwords.

## 3. Build the final package

1. Put the values in [`store/identity.json`](../store/identity.json), with the reserved name as `displayName`. The file has placeholders until then, and **the Store rejects a package built with them**.
2. Push. The **Build STUDIÉ** workflow makes `STUDIE-Store-x64.msix`, installs it on a clean Windows machine and checks that it opens. Download it from the `STUDIE-Store` artifact.

To build it on Windows yourself: `npm run desktop:build:windows`, then `./store/build-msix.ps1`.

Each update needs a higher version number. See [PACKAGING.md](PACKAGING.md#releasing-a-new-version).

## 4. Submit it (you)

Choose **Start submission** and fill in:

| Section | What to enter |
| --- | --- |
| Pricing and availability | Free. Audience: see below. |
| Properties | Category: Productivity. Privacy policy: `https://github.com/furiousabdo/assignment_tracker/blob/claude/project-thread-4o2wgb/PRIVACY.md` |
| Age ratings | Answer the questionnaire. STUDIÉ has no ads, purchases, chat, shared content or location use. |
| Packages | Upload `STUDIE-Store-x64.msix`. |
| Store listing | The text below, plus the images in [`store/screenshots`](../store/screenshots). |
| Submission options | Reason for `runFullTrust`: see below. |

**Who can see it**

- **Private audience:** only people whose Microsoft account emails you add can find or install it. They need personal accounts, not school ones. You can make it public later.
- **Public:** anyone can install it. You [can't switch back to private](https://learn.microsoft.com/en-us/windows/uwp/publish/choose-visibility-options).

For a group of friends, start with a private audience.

**Reason for `runFullTrust`**

> STUDIÉ is a Win32 desktop app built with Tauri. It needs runFullTrust to run its desktop executable, which shows the interface in WebView2 and keeps the user's data in a local SQLite database. It doesn't need administrator rights and doesn't collect data.

**Short description**

> Your academic life, beautifully organized. An offline planner for tasks, assignments, exams, projects and focus sessions.

**Description**

> STUDIÉ brings your whole semester into one calm place.
>
> • See what matters first. Every task gets a priority score you can understand and adjust.
> • Not sure where to start? Say how much time and energy you have, and STUDIÉ suggests what to work on next.
> • Track assignments, group projects and exams, with milestones, topic checklists and a revision planner.
> • Plan in month, week, day or agenda view, and drag anything to reschedule it.
> • Study with a focus timer, full screen mode and ambient sound.
> • Keep Markdown notes and resources next to the course they belong to.
> • Follow your progress with analytics based only on what you record.
> • Make it yours with six themes, each in light and dark.
>
> STUDIÉ works offline, needs no account and keeps your data on your own computer. Reminders appear while the app is open.

## Moving from the normal installer

Use one version, not both. Before switching, use **Settings > Data and storage > Export**, uninstall the old version, install from the Store, then **Import**.

**Uninstalling the Store version deletes its data, including its automatic backups.** Export first.
