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
The dashboard shows how many articles are published, scheduled and in draft, how many courses are published (out of the 16 allowed), the latest changes, and shortcuts. Sections marked "Coming in this build" are delivered in later stages.

![Dashboard](screenshots/admin-dashboard.png)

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
