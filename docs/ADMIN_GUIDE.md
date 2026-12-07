# Al Novelle website admin: staff guide

The admin is at **`/admin`** on the website (for example `https://novelle.ae/admin`). Search engines never index it.

## Contents
- [Signing in](#signing-in)
- [Forgot your password](#forgot-your-password)
- [Your account](#your-account)
- [Two-step verification (strongly recommended)](#two-step-verification-strongly-recommended)
- [Dashboard](#dashboard)
- [Blog articles](#blog-articles)
- [Authors, categories and tags](#authors-categories-and-tags)
- [Media library](#media-library)
- [Courses](#courses)
- [Site settings (admins only)](#site-settings-admins-only)
- [SEO settings](#seo-settings)
- [Enquiries](#enquiries)
- [Roles](#roles)
- [Managing users (admins only)](#managing-users-admins-only)
- [If something goes wrong](#if-something-goes-wrong)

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

![Forgot password page](screenshots/admin-forgot-password.png)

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

![Account page with two-step verification](screenshots/admin-account.png)

## Dashboard
The dashboard shows how many articles are published, scheduled and in draft, how many courses are published (out of the 16 allowed), the latest changes, and shortcuts.

![Dashboard](screenshots/admin-dashboard.png)

## Blog articles
Open **Blog** to see every article with its state, author, categories, publish date and who changed it last. Search by title, filter by state, category or author, and click a column heading to sort. Each row has **Edit**, **View live** (or **Preview** for drafts), **Duplicate** and **Delete**.

![Blog list](screenshots/admin-blog-list.png)

**States**
| State | Meaning | Public? |
|---|---|---|
| Draft | Never public. It may already have a publish date for later | No: the address shows "Article Not Found" |
| Scheduled | Published with a future date and time | Not yet. It goes live by itself within about a minute of that time; nobody has to do anything |
| Published | Live | Yes, on `/blog`, the home page and in the sitemap |
| Unpublished | Was live, then taken down | No |

### Writing an article
Click **New post**.

![Editor](screenshots/admin-post-editor.png)

1. **Title.** The slug (the end of the web address) fills in from it. You can edit it; it must be lowercase letters, numbers and single hyphens, and the editor tells you straight away if another article uses it.
2. **Body.** The toolbar has headings (Heading 2 for sections, Heading 3 below that; the title is already the page's Heading 1, so a Heading 1 in the text is shown as Heading 2 on the website), bold, italic, underline, bullet and numbered lists, quotes, links, images, video, alignment and "clear formatting".
   - **Links:** select text, click the link button, paste the address. Choose **Open link in… New tab** for other websites. Set **Rel** to *nofollow* for links you don't vouch for, and *sponsored* for paid or affiliate links.
   - **Images:** click the image button, then the folder icon to pick from the media library or upload a new one. Every image needs an **Alternative description** (what the image shows, for screen readers and Google); the article won't save without it. Use the alignment buttons to place it left, centre or right. Images pasted from other websites are refused: upload them instead.
   - **Video:** click the video button and paste a YouTube or Vimeo address (for example `https://www.youtube.com/watch?v=…`). Other sites can't be embedded. YouTube videos play from its privacy-enhanced domain.
3. **Excerpt.** One or two sentences shown on the blog list (aim for 120–300 characters).
4. **Featured image.** The large picture at the top and on the blog card. Pick it from the library and check its alt text.
5. **Author and topics.** Choose the author. Type a category or tag and press Enter (or a comma) to add it; a new name is created on the spot. Click × on a chip to remove it.
6. **SEO.** See below.

### Saving, previewing and publishing
- **Save draft** keeps it private. **Preview** (after the first save) opens the article as visitors will see it, with a "Preview — not public" banner; only signed-in staff can open it.
- **Publish now** makes it live at once. If you chose a date in the past, the article shows that date; with no date it uses the current time. A date you choose is kept when you save a draft.
- To **schedule**, pick a date and time in **Publish date and time** (Dubai time), then click **Schedule**.
- On a live article, **Update** saves your changes and **Unpublish** takes it down.
- **Ctrl+S** (Windows) or **Cmd+S** (Mac) saves.
- **Changing the slug** of a live article is allowed: the old address keeps working and forwards visitors and Google to the new one.
- If you try to leave with unsaved changes, the browser asks first. If the browser crashes, the editor offers to **restore** what you typed.
- If someone else saved the same article while you were editing, you'll see "This post was updated by someone else". **Reload** shows their version (your unsaved changes are lost); **Overwrite** replaces theirs with yours; **Keep editing** lets you copy your text first.

If saving takes more than 20 seconds you'll see "Save is taking too long — your changes are kept, try again." Nothing you typed is lost: click **Try again**.

### SEO panel
![SEO panel](screenshots/admin-seo-panel.png)

- **SEO title** (aim for 50–60 characters) and **SEO description** (120–160). Leave them blank to use the article title and excerpt. The counters turn red when outside the range; you can still save.
- The **snippet preview** shows roughly how the article will look in Google.
- **Social share image:** the picture shown when the page is shared on WhatsApp, Facebook or LinkedIn. 1200 × 630 pixels works best, and alt text is required. Left empty, the featured image (hero image on a course) is used, then the site default.
- **Canonical URL:** leave blank unless the article was first published on another website.
- **Show in search results** and **Let search engines follow links:** leave both on unless you have a reason to hide the article from Google. Hidden articles are also left out of the sitemap.

### Duplicating and deleting
**Duplicate** makes a draft copy (slug ending `-copy`). **Delete** asks for confirmation and can't be undone; the address then shows "Article Not Found".

## Authors, categories and tags
**Authors & Trainers** has two tabs. **Authors** holds the people shown on articles (name, slug, short bio and photo). **Categories & Tags** has a tab for each. You can rename a category or tag, or change its slug, at any time; articles update automatically. Deleting one removes it from its articles, not the articles themselves; the confirmation says how many articles use it.

![Categories](screenshots/admin-categories.png)

## Media library
Open **Media** to see every uploaded image. Drag images onto the drop area, or click **Upload images**. JPEG, PNG and WebP up to 8 MB are accepted; each image is resized to at most 2000 px wide, converted to WebP and stripped of hidden data such as GPS location.

![Media library](screenshots/admin-media-library.png)

Click an image to edit its alt text, copy its address or delete it. An image that is still used (in an article, as a featured image, an author photo or on a course) can't be deleted: the panel lists where it's used, with links, so you can replace it first.

## Courses
Open **Courses**. The bar at the top shows how many courses are published out of the 16 the site allows. When all 16 are published it turns red: to publish another, unpublish one first. Drafts stay saved and can be published again later.

![Course list](screenshots/admin-course-list.png)

The list is in the same order as the site (`/courses` and the four courses on the homepage). To change the order, drag the handle on the left of a row, or use the up and down arrows. With the keyboard: focus the handle, press Space, move with the arrow keys, press Space again. The order saves by itself. Search and the Status and Category filters narrow the list; clear them to reorder. Each row has **Edit**, **View live** (or **Preview** for drafts), **Publish** / **Unpublish**, **Duplicate** and **Delete**.

### Editing a course
Click **New course**, or a course title. The editor has a section menu on the left: Basics, Hero, Key details, Overview, Curriculum, Batches, Trainers, FAQs and SEO. A section with a problem is marked in red.

![Course editor](screenshots/admin-course-editor.png)

- **Basics:** title, address (slug), Arabic title, category (pick one or add a new one), tagline, the pill label and badge shown on the course card, and availability ("Coming Soon" changes the card button to **Register Your Interest**).
- **Hero:** the banner image from the media library. Alt text is required.
- **Key details:** duration, certification, fees (free text, e.g. "AED 2,500 + VAT") and eligibility. Empty details are hidden on the page.
- **Overview:** formatted text, like an article. The course title is already the page's Heading 1.
- **Curriculum:** click **Add module**, give it a title and a description. Click a module's title to open or close it. Reorder with the handle or the arrows. **Remove** shows an **Undo** button for a few seconds.
- **Batches:** label, start date, optional end date and note. Batches that have ended are marked **Past** and disappear from the public page by themselves. **Sort by start date** puts them in date order. With no upcoming batch the page says "Contact us for the next intake."
- **Trainers:** choose existing trainers, or click **New trainer** to add one without leaving the course. The order here is the order on the page.
- **FAQs:** question and answer pairs. They also feed Google's FAQ results.
- **SEO:** the same panel as articles, with a Google preview.

**Save draft** keeps the course hidden. **Publish** puts it live within a minute on its own page (`/courses/<slug>`), on `/courses`, in the enquiry forms and in the sitemap. On a live course the buttons are **Update** and **Unpublish**. If all 16 places are taken, publishing shows "You already have 16 published courses, the maximum. Unpublish another course first, then publish this one." and nothing changes. **Preview** opens the page as the public would see it, with a "Preview — not public" banner. Changing the slug of a live course keeps the old address working: it redirects to the new one. Ctrl/Cmd+S saves, unsaved changes are kept in the browser if the tab closes, and if someone else saved the course meanwhile you're asked whether to reload or overwrite.

### Trainers
**Authors & Trainers → Trainers** lists every trainer with the courses they teach. A trainer has a name, address (slug), title or credentials, short bio and photo. Deleting a trainer removes them from their courses (the courses stay); the confirmation lists those courses first.

![Trainers](screenshots/admin-trainers.png)

### The public course page
Each course page has the banner with **Enquire now** and **Ask on WhatsApp**, the key details, overview, curriculum, upcoming batches, trainers, FAQs, related courses from the same category and a closing call to action. On a phone an **Enquire now** bar stays at the bottom of the screen; on a computer the enquiry card stays beside the content. **Enquire now** opens the contact form with the course already selected.

![Course page on a computer](screenshots/course-page-desktop.png)

![Course page on a phone](screenshots/course-page-mobile.png)

## Site settings (admins only)
Open **Site Settings**. Everything here appears on the website within a minute of saving, on every page that shows it (footer, contact page, homepage FAQ, enquiry forms and the information Google reads).

![Site settings](screenshots/admin-site-settings.png)

- **Contact details:** the phone number exactly as it should be shown, the WhatsApp number (digits only, with the country code, e.g. 971507629543), email, brand name, address (separate the parts with commas) the Google Maps link behind "Open in Google Maps", and the **contact page map** (in Google Maps: **Share → Embed a map**, then paste only the address inside `src="…"`).
- **Opening hours:** switch each day open or closed and set its times. Days with the same hours are grouped automatically ("Monday – Saturday · 9:00 AM – 6:00 PM").
- **Social links:** paste the full address of each profile. Empty ones are hidden.
- **Business information:** legal name, trade licence, structured address, logo and map position, used by Google. Switch on **"Address, opening hours and map position are confirmed"** only once the details are correct: from then on Google is told the academy is a local business at that address with those hours.
- **Homepage:** the hero tagline, the two title lines (the second is shown in gold), the description, and the hero and statement images (chosen from the media library).

Click **Save changes** at the bottom. A field with a problem is marked in red and nothing is saved until it's fixed. If another admin saved settings while you were editing, you're asked whether to load their version or overwrite it.

## SEO settings
Open **SEO Settings** (admins and content editors). This controls how the main pages look in Google and when shared on WhatsApp, Facebook or LinkedIn. Articles and courses have their own SEO panel in their editors.

![SEO settings](screenshots/admin-seo-settings.png)

- **Sitewide defaults:** the title template (how page names are combined with the brand, e.g. "Gallery | Al Novelle"; keep the `%s`), the default title and description, and the default social image (1200 × 630 px) used when a page, article or course has none.
- **One card per page** (Home, About, Courses, Blog, Gallery, Contact): SEO title, meta description, an optional social image and **Show in search results**. Leave a field empty to keep the built-in text, shown greyed out. The counters turn red outside the recommended lengths (titles 50–60, descriptions 120–160 characters), and the Google preview under each card updates as you type. Switching **Show in search results** off hides the page from Google and from the sitemap.

## Enquiries
The contact page form and the homepage **Book a Visit** form email each enquiry to the admissions inbox. Reply to the email to answer the person directly. The subject says which course they asked about, e.g. "New enquiry: Dermaplaning — Layla Haddad".

If an enquiry can't be sent (for example the email service is down), the visitor sees a message with WhatsApp and phone buttons instead; the form never pretends it worked. Spam protection is automatic: obvious bots are silently ignored, and one connection can send at most 5 enquiries in 10 minutes (one email address at most 3 per hour).

![Contact form with errors](screenshots/contact-form-errors.png)

## Roles
| | Admin | Content editor |
|---|---|---|
| Articles, courses, media, authors, categories and tags, SEO settings | Yes | Yes |
| Site settings | Yes | No |
| Users (invite, roles, deactivate, remove) | Yes | No |

A content editor doesn't see **Users** or **Site Settings** in the sidebar. Opening the address directly shows "You don't have access to this page."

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

If the page says user management "needs the Supabase service-role key", contact your developer.

## If something goes wrong
| You see | Do this |
|---|---|
| "Save is taking too long" or an offline message | Keep the tab open, check your internet, click **Try again** |
| "Something went wrong" page | Reload. If it continues, send your developer the page address and the time |
| A change isn't on the website | Wait a minute, then reload |
| No invitation or reset email | Check spam; ask an admin to check the address |
