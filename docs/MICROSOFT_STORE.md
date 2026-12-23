# Publishing STUDIÉ in the Microsoft Store

People who install from the Store don't get the "unknown publisher" warning, because [Microsoft signs Store packages itself](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options), for free.

The app is reserved as **STUDIÉ Student Planner**. Its identity is in [`store/identity.json`](../store/identity.json), and must keep matching **Product identity** in Partner Center.

## Submitting it

Open the app in [Partner Center](https://aka.ms/submitwindowsapp) and choose **Start submission**. Save each page as you go.

### Before you start: add your friends

1. Go to **Engage > Customer groups > Create new group**.
2. Name it `Friends` and keep **Known user group** selected.
3. Enter their personal Microsoft account emails, and yours. School and work accounts don't work.

You can add more people later without a new submission.

### 1. Pricing and availability

- **Markets:** leave the default.
- **Audience:** choose **Private audience**, then `Friends`. You can make the app public later, but you [can't go from public back to private](https://learn.microsoft.com/en-us/windows/uwp/publish/choose-visibility-options).
- **Base price:** Free.
- Leave the rest as it is.

### 2. Properties

- **Category:** Productivity.
- **Personal information:** if it's already set to **Yes**, leave it. Otherwise choose **No**.
- **Privacy policy URL**, either way:
  `https://github.com/furiousabdo/assignment_tracker/blob/claude/project-thread-4o2wgb/PRIVACY.md`
- **Website:** `https://github.com/furiousabdo/assignment_tracker`
- **Product declarations:** untick **Windows can include this product's data in automatic backups to OneDrive**, because the privacy policy says data stays on the computer. Leave the others as they are.

### 3. Age ratings

Choose the option for a utility or productivity app, and answer truthfully. STUDIÉ has no violence, gambling, ads, purchases, chat, sharing between users, web browsing or location use.

### 4. Packages

Upload `STUDIE-Store-x64.msix` and wait until it says **Validated**. Tick only **Windows 10/11 Desktop**.

### 5. Store listing, English (United States)

- **Product name:** STUDIÉ Student Planner
- **Description** and **Short description:** copy them from below.
- **What's new:** leave it empty the first time.
- **Screenshots:** upload the five numbered images from [`store/screenshots`](../store/screenshots).
- **1:1 App tile icon (300 x 300):** upload `logo-300x300.png`.

### 6. Submission options

- **Publishing hold:** keep the default.
- **Notes for certification** and **runFullTrust:** copy them from below.

Then choose **Submit for certification**. Microsoft says it can take [up to three business days](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/app-certification-process). If it fails, the report says why.

When it passes, copy the private audience link from the **Product identity** page and send it to your friends. The normal Store link won't work for them.

## Updating the live app

1. Open the app in [Partner Center](https://aka.ms/submitwindowsapp) and choose [**Start update**](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/publish-update-to-your-app-on-store) in the **Product release** section. Everything from the last submission is already filled in.
2. **Packages:** upload the new `STUDIE-Store-x64.msix` and wait for **Validated**. If Partner Center says the older package is redundant, remove the older one. Leave gradual rollout and mandatory update unticked.
3. **Store listing:** fill in **What's new**, and replace the screenshots and the app tile icon if they changed.
4. Choose **Submit for certification**. The live version stays available until the update passes, then the Store updates people automatically.

**What's new in 1.2.1**

```
• A new logo.
• Switching between light and dark now spreads out in a circle from the button.
• Undo for completing, archiving and bulk editing tasks.
• Much faster with long task lists, boards and calendars.
• Repeating tasks no longer create duplicates, and dates stay right overnight.
• Clearer text in every theme, and better keyboard and screen reader support.
```

## Text to copy

**Short description**

```
Your academic life, beautifully organized. An offline planner for tasks, assignments, exams, projects and focus sessions.
```

**Description**

```
STUDIÉ brings your whole semester into one calm place.

• See what matters first. Every task gets a priority score you can understand and adjust.
• Not sure where to start? Say how much time and energy you have, and STUDIÉ suggests what to work on next.
• Track assignments, projects and exams, with milestones, topic checklists and a revision planner.
• Plan in month, week, day or agenda view, and drag anything to reschedule it.
• Study with a focus timer, full screen mode and ambient sound.
• Keep Markdown notes and resources next to the course they belong to.
• Follow your progress with analytics based only on what you record.
• Make it yours with six themes, each in light and dark.

STUDIÉ works offline, needs no account and keeps your data on your own computer. Reminders appear while the app is open.
```

**Notes for certification**

```
No account or internet connection is needed. On first launch, choose "Set up STUDIÉ", go through the short setup, and pick "Explore with sample data" on the last step to see every screen with content. All data is stored locally.
```

**Reason for runFullTrust**

```
STUDIÉ is a Win32 desktop app built with Tauri. It needs runFullTrust to run its desktop executable, which shows the interface in WebView2 and keeps the user's data in a local SQLite database. It doesn't need administrator rights and doesn't collect data.
```

## Building the package

The **Build STUDIÉ** workflow packs `STUDIE-Store-x64.msix`, installs it on a clean Windows machine, checks that it opens, and runs the Windows App Certification Kit. The result goes into a draft release called `store-v` plus the version, which only people who can edit the repository see.

The package is unsigned until Microsoft signs it, so it can't be installed by opening it.

To build it on Windows yourself: `npm run desktop:build:windows`, then `./store/build-msix.ps1`. Each update needs a [higher version number](PACKAGING.md#releasing-a-new-version).

## Moving from the normal installer

Use one version, not both. Before switching, use **Settings > Data and storage > Export**, uninstall the old version, install from the Store, then **Import**.

**Uninstalling the Store version deletes its data, including its automatic backups.** Export first.
