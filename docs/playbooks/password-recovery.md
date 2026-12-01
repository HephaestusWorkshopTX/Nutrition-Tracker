# Password recovery

This server has **no email or SMS**, so a reset link cannot be mailed. Recovery is
driven by whoever has access to the server itself (can edit config files and
restart). There are two paths: a graphical token flow, and a direct database
reset for when the API cannot be used at all.

## Prerequisites (host stack)

The app source lives in `Apps/Nutrition-Tracker`; the running host uses
`docker-files/Nutrition-Tracker/` for uncommitted server files only (`.env`,
`data/`). Code changes ship from the dev clone: push → host `git pull` +
`./deploy.sh`.

## Option 1 — Graphical token reset (recommended)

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

## Option 2 — Direct database reset (nuclear option)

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
invalidation, and password complexity. Run `npm run test:quick` (server) and
`npm run check` (web) after touching any of the files above.
