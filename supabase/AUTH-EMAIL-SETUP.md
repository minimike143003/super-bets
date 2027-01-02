# SUPER BETS — Authentication email setup

These files are private source assets excluded from the Cloudflare public asset directory by `.assetsignore`. They are not automatically installed in hosted Supabase.

## Hosted Supabase Auth

- Keep email confirmation enabled. Check the current Auth settings and existing redirect allowlist before any change.
- Set the Site URL to `https://super-bets.pt`; allow `https://super-bets.pt/profile.html` for the signup and password recovery email callbacks. Preserve other verified required existing redirect URLs.
- Authentication > Emails > SMTP Settings: enable custom SMTP after the sender can send and receive. For initial Google Workspace SMTP: sender name SUPER BETS, sender/SMTP username geral@super-bets.pt, smtp.gmail.com, port 587 (STARTTLS). Create a separate Google app password only if permitted by Workspace policy and two-step verification. Enter it directly in the Supabase dashboard; never store the secret in Git, public assets, a message or SQL. Do not use the normal account password. For higher volume, prefer a dedicated transactional service with narrowly scoped credentials. Review sending limits and abuse protection; don't disable rate limits.
- Authentication > Email Templates: copy the matching HTML into the body editor. Save only after reviewing the genuine `{{ .ConfirmationURL }}` variable. Do not use external tracking or replace it with a static account link.
  - Confirm signup subject: **SUPER BETS — Confirma o teu email** — `email-templates/confirm-signup.html`.
  - Reset password subject: **SUPER BETS — Recuperação de palavra-passe** — `email-templates/reset-password.html`.
- Test with an authorized separate mailbox: create a test account, check the actual sender, click the confirmation link, sign in, request recovery, click the recovery link on the official domain, set a unique new password, and sign in again. Never disclose confirmation URLs or reset tokens in screenshots, tickets or logs. Validate support and privacy mail aliases by sending test messages to them. Do not mark the flow verified until the test succeeds.

References: https://supabase.com/docs/guides/auth/auth-smtp and https://supabase.com/docs/guides/auth/auth-email-templates.
