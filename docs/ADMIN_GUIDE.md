# Al Novelle website admin: staff guide

The admin is at **`/admin`** on the website (for example `https://novelle.ae/admin`). Search engines never index it.

## Signing in
1. Open `/admin`. You are taken to the sign-in page.
2. Enter your email and password, then click **Sign in**. **Show** reveals the password while you type.
3. If two-step verification is on, enter the 6-digit code from your authenticator app.

If the email or password is wrong, the page always says "Email or password is incorrect." It doesn't tell you which one was wrong. After 5 failed attempts in 15 minutes, sign-in pauses and the page tells you how many minutes to wait.

To sign out, click **Log out** at the top right.

![Sign-in page](screenshots/admin-login.png)

## Forgot your password
1. On the sign-in page, click **Forgot your password?**
2. Enter your email and click **Send reset link**. The page shows the same message whether or not the email has an account.
3. Open the email from Al Novelle and click the link. It works once and expires after an hour.
4. Choose a new password: at least 10 characters, with letters and numbers. You are then signed in.

You can request at most 3 reset emails per hour.

## Your account
**Account** in the sidebar lets you:
- change your name;
- change your password (you must enter your current password first);
- set up or remove two-step verification.

## Two-step verification (strongly recommended)
After your password, you also enter a 6-digit code from an app on your phone, so a stolen password alone can't open the admin. Until you set it up, a reminder appears at the top of the admin; you can dismiss it for the session.

To set it up:
1. Install an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password or similar).
2. Go to **Account → Two-step verification → Set up two-step verification**.
3. Scan the QR code with the app, or type the key shown under it.
4. Enter the 6-digit code from the app and click **Turn on**.

From then on, every sign-in asks for a code. To remove the authenticator, sign in with your code first, then click **Remove** on Account.

**Lost your phone?** Ask an admin to click **Reset 2FA** next to your name on **Users**, then set it up again.

## Dashboard
The dashboard shows how many articles are published, scheduled and in draft, how many courses are published (out of the 16 allowed), the latest changes, and shortcuts. Sections still marked "Coming in this build" (courses, SEO settings, site settings) are delivered in later stages.

![Dashboard](screenshots/admin-dashboard.png)

## Blog articles
Open **Blog** to see every article with its state, author, categories, publish date and who changed it last. Search by title, filter by state, category or author, and click a column heading to sort. Each row has **Edit**, **View live** (or **Preview** for drafts), **Duplicate** and **Delete**.

![Blog list](screenshots/admin-blog-list.png)

**States**
| State | Meaning | Public? |
|---|---|---|
| Draft | Never published | No: the address shows "Article Not Found" |
| Scheduled | Published with a future date and time | Not yet. It goes live by itself within about a minute of that time; nobody has to do anything |
| Published | Live | Yes, on `/blog`, the home page and in the sitemap |
| Unpublished | Was live or scheduled, then taken down | No |

### Writing an article
Click **New post**.

![Editor](screenshots/admin-post-editor.png)

1. **Title.** The slug (the end of the web address) fills in from it. You can edit it; it must be lowercase letters, numbers and single hyphens, and the editor tells you straight away if another article uses it.
2. **Body.** The toolbar has headings (Heading 2 for sections, Heading 3 below that), bold, italic, underline, bullet and numbered lists, quotes, links, images, video, alignment and "clear formatting".
   - **Links:** select text, click the link button, paste the address. Choose **Open link in… New tab** for other websites. Set **Rel** to *nofollow* for links you don't vouch for, and *sponsored* for paid or affiliate links.
   - **Images:** click the image button, then the folder icon to pick from the media library or upload a new one. Every image needs an **Alternative description** (what the image shows, for screen readers and Google); the article won't save without it. Use the alignment buttons to place it left, centre or right. Images pasted from other websites are refused: upload them instead.
   - **Video:** click the video button and paste a YouTube or Vimeo address (for example `https://www.youtube.com/watch?v=…`). Other sites can't be embedded. YouTube videos play from its privacy-enhanced domain.
3. **Excerpt.** One or two sentences shown on the blog list (aim for 120–300 characters).
4. **Featured image.** The large picture at the top and on the blog card. Pick it from the library and check its alt text.
5. **Author and topics.** Choose the author. Type a category or tag and press Enter (or a comma) to add it; a new name is created on the spot. Click × on a chip to remove it.
6. **SEO.** See below.

### Saving, previewing and publishing
- **Save draft** keeps it private. **Preview** (after the first save) opens the article as visitors will see it, with a "Preview — not public" banner; only signed-in staff can open it.
- **Publish now** makes it live at once.
- To **schedule**, pick a date and time in **Publish date and time** (Dubai time), then click **Schedule**.
- On a live article, **Update** saves your changes and **Unpublish** takes it down.
- **Ctrl+S** (Windows) or **Cmd+S** (Mac) saves.
- **Changing the slug** of a live article is allowed: the old address keeps working and forwards visitors and Google to the new one.
- If you try to leave with unsaved changes, the browser asks first. If the browser crashes, the editor offers to **restore** what you typed.
- If someone else saved the same article while you were editing, you'll see "This post was updated by someone else". **Reload** shows their version (your unsaved changes are lost); **Overwrite** replaces theirs with yours; **Keep editing** lets you copy your text first.

### SEO panel
![SEO panel](screenshots/admin-seo-panel.png)

- **SEO title** (aim for 50–60 characters) and **SEO description** (120–160). Leave them blank to use the article title and excerpt. The counters turn red when outside the range; you can still save.
- The **snippet preview** shows roughly how the article will look in Google.
- **Canonical URL:** leave blank unless the article was first published on another website.
- **Show in search results** and **Let search engines follow links:** leave both on unless you have a reason to hide the article from Google. Hidden articles are also left out of the sitemap.

### Duplicating and deleting
**Duplicate** makes a draft copy (slug ending `-copy`). **Delete** asks for confirmation and can't be undone; the address then shows "Article Not Found".

## Authors, categories and tags
**Authors** holds the people shown on articles (name, slug, short bio and photo). **Categories & Tags** has a tab for each. You can rename a category or tag, or change its slug, at any time; articles update automatically. Deleting one removes it from its articles, not the articles themselves; the confirmation says how many articles use it.

## Media library
Open **Media** to see every uploaded image. Drag images onto the drop area, or click **Upload images**. JPEG, PNG and WebP up to 8 MB are accepted; each image is resized to at most 2000 px wide, converted to WebP and stripped of hidden data such as GPS location.

![Media library](screenshots/admin-media-library.png)

Click an image to edit its alt text, copy its address or delete it. An image that is still used (in an article, as a featured image, an author photo or on a course) can't be deleted: the panel lists where it's used, with links, so you can replace it first.

## Roles
| | Admin | Content editor |
|---|---|---|
| Articles, courses, media, authors, categories and tags, SEO | Yes | Yes |
| Site settings | Yes | No |
| Users (invite, roles, deactivate, remove) | Yes | No |

A content editor doesn't see **Users** in the sidebar. Opening the address directly shows "You don't have access to this page."

## Managing users (admins only)
Open **Users**.

![Users](screenshots/admin-users.png)

- **Invite:** enter the name, email and role, then click **Send invitation**. The person gets an email to set their password; the link expires after 1 hour. If it runs out, remove the person and invite them again.
- **Change role:** pick a different role in the person's row and confirm.
- **Deactivate:** stops the person signing in straight away, and keeps their account and content. **Reactivate** undoes it.
- **Reset 2FA:** removes their authenticator so they can set it up again.
- **Remove:** permanently deletes the account. Content they wrote stays. This can't be undone.

Two safety rules apply:
- You can't deactivate or remove your own account.
- The site always keeps at least one active admin. Make someone else an admin before you demote, deactivate or remove the last one.

If the page says user management "needs the Supabase service-role key", the server isn't fully configured yet (FINAL_RUNBOOK §3).
