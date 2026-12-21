# AgriNest web

The Next.js app contains the public landing page, glassmorphism dashboard, and authentication routes. Set `NEXT_PUBLIC_API_URL` to the Django server origin (for example `http://localhost:8000`) before running.

```powershell
$env:NEXT_PUBLIC_API_URL = "http://localhost:8000"
npm install
npm run dev
```

Authentication routes: `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`, `/resend-verification`, and `/profile`. Private dashboard routes require a live API session and redirect unauthenticated users to sign in. Web refresh credentials are HttpOnly cookies; access tokens remain in memory and are never saved in local storage.

For backend setup, SMTP, PostgreSQL, Redis, and production security configuration, see the repository [README](../../README.md).
