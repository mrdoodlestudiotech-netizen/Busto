# BUSTO Admin setup

The admin panel is served at `/admin.html`. It uses a separate administrator account and does not use or alter passenger login.

Add these entries to `backend/.env` and choose your own administrator email and strong password:

```env
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=replace-with-a-strong-password
ADMIN_TOKEN_SECRET=replace-with-a-long-random-secret
ADMIN_REGISTRATION_CODE=replace-with-a-long-random-one-time-code
```

On the admin sign-in page, choose **Register** to create the first administrator account. Enter the email and password you want to use, plus `ADMIN_REGISTRATION_CODE`. Registration is one-time; later visits use **Sign in**. The original `ADMIN_EMAIL` and `ADMIN_PASSWORD` account remains available too.

Generate a random token secret in PowerShell with:

```powershell
[Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
```

Restart the backend after changing `.env`, then open `http://localhost:5173/admin.html` and sign in with the configured email and password. The signed admin session lasts eight hours and is held in the current browser tab's session storage.

The panel is read-only. It displays bus status and GPS timestamps, registered user names and emails, reports, and support requests. Password hashes and salts are never returned by its API.
