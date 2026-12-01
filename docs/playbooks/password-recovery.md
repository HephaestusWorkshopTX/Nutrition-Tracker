# Password recovery

This server has **no email or SMS**, so a reset link cannot be mailed. Recovery
is driven by whoever has access to the server itself (can edit config files and
restart). There are now three paths: a graphical token flow, an email-based
self-service flow, and a direct database reset for when the API cannot be used
at all.

## Prerequisites (host stack)

The app source lives in `Apps/Nutrition-Tracker`; the running host uses
`docker-files/Nutrition-Tracker/` for uncommitted server files only (`.env`,
`data/`). Code changes ship from the dev clone: push → host `git pull` +
`./deploy.sh`.

## Option 1 — Graphical token reset (recommended, no email needed)

The server admin creates a single-use token; the account holder enters it on a
`/reset-password` page and picks a new password. No contact info is needed —
the admin hands the token to the holder out of band (in person, phone, etc.).

**1. Enable recovery on the server.** In the host `.env` (not committed):

```
PASSWORD_RESET_ENABLED=1
PASSWORD_RESET_SECRET=<something only server admins know>
```

Restart the server (`./deploy.sh` pulls and redeploys). Until both are set,
`/api/auth/reset-request` returns 403 and the secret header is required.

**2. Create a token.** The admin calls the reset-request endpoint (no sign-in):

```
curl -X POST http://<server>/api/auth/reset-request \
  -H 'Content-Type: application/json' \
  -H "X-Reset-Secret: $PASSWORD_RESET_SECRET" \
  -d '{"name":"Morgan"}'
```

Response (the token is shown once):

```json
{ "token": "abc123...", "expiresAt": "2026-...Z" }
```

**3. Hand the token to the account holder.** They open
`/reset-password?token=<token>` (or the "Forgot your password?" link on the
sign-in page), paste the token, and set a new password (min 8 characters).

**4. After reset.** The token is consumed (single-use, 1-hour lifetime) and
**every session for that account is signed out**. The holder signs in with the
new password at `/login`.

### Endpoints

| Endpoint | Auth | Notes |
| --- | --- | --- |
| `POST /api/auth/reset-request` | `X-Reset-Secret` header | Creates + returns one token for `name`. Requires `PASSWORD_RESET_ENABLED=1`. |
| `GET /api/auth/reset-validate/:token` | none | Probes whether a token is still valid (used by the reset page). |
| `POST /api/auth/reset-password` | none | `{ token, password }` → verifies, consumes token, changes hash, signs out all sessions. |

### Files and symbols

Search by symbol — `resetRequest`, `resetPassword`, `resetValidate` in
`server/src/routes/authRoutes.ts`; `createPasswordResetToken`,
`consumePasswordResetToken` in `server/src/db/passwordResets.ts`;
`updatePassword` in `server/src/db/users.ts`;
`deleteSessionsForUser` in `server/src/db/sessions.ts`;
`ResetPasswordPage` in `web/src/pages/ResetPasswordPage.tsx`.

## Option 2 — Email-based self-service reset (user adds their own email)

The account holder adds a verified email to their profile in Settings. When
they forget their password, they enter their email on the login page and
receive a reset link directly to their inbox. No admin involvement needed.

### Prerequisites

- SMTP must be configured on the server:
  - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` in `.env`
  - `EMAIL_RESET_ENABLED=1` in `.env`
- Each account holder adds their own email via Settings → "Email for password
  reset". A verification email is sent; clicking the link marks the email as
  verified.

**1. Account holder adds their email.** In Settings, add a verified email
address. A confirmation link is sent to that address; clicking it marks the
email as verified on the server.

**2. User forgets password.** On the login page, they click "Forgot your
password?" and enter their verified email. A reset link is emailed to them.

**3. User sets a new password.** They click the link in the email and set a
new password (min 8 characters). All sessions for that account are signed out.

### Endpoints

| Endpoint | Auth | Notes |
| --- | --- | --- |
| `PUT /api/auth/email` | user | Add/update email (sends verification). |
| `POST /api/auth/email/verify` | user | Confirm email with token. |
| `DELETE /api/auth/email` | user | Remove email from account. |
| `POST /api/auth/reset-request-by-email` | none | Look up user by verified email, send reset link via email. |
| `GET /api/auth/reset-validate-by-email/:token` | none | Probe token validity before showing form. |

### Files and symbols

Search by symbol — `setEmail`, `verifyEmail`, `removeEmail` in
`server/src/routes/authRoutes.ts`; `createEmailToken`,
`consumeEmailToken` in `server/src/db/emailVerification.js`;
`sendEmail` in `server/src/integrations/email.ts`; `ResetPasswordPage`,
`LoginPage` in web pages; `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`,
`SMTP_FROM`, `EMAIL_RESET_ENABLED`.

## Option 3 — Direct database reset (nuclear option)

Use this when the server won't start, you can't call the API, or there is no
admin who can sign in. It rewrites the password hash directly in SQLite.

```
cd Apps/Nutrition-Tracker/server
DATA_DIR=/path/to/server/data NUTRITION_RESET_PASSWORD=newpw \
  node scripts/reset-password.mjs --user Morgan
```

Set `NUTRITION_RESET_PASSWORD` to the new password, or type it when prompted.
The script updates `users.password_hash` (same scrypt scheme as the API) and
deletes all sessions for that account, then prints a confirmation.

Files: `server/scripts/reset-password.mjs`.

## Tests

`server/src/test/integration/passwordReset.test.ts` covers the three endpoints:
disabled by default, secret protection, single-use/expiry, session
invalidation, and password complexity.

`server/src/test/integration/emailReset.test.ts` (new) covers email-based
reset flow: adding/verifying email, requesting reset link, resetting password
with email token, and token invalidation.

Run `npm run test:quick` (server) and `npm run check` (web) after touching
any of the files above.
