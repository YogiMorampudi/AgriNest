# AgriNest

AgriNest contains a Next.js web app, an Expo mobile app, and a Django REST API. The landing page remains public; dashboard, profile, farm, and crop records require authentication. The farm and crop sections are connected to the API; dashboard figures outside those sections remain illustrative preview data.

## Local development

1. Copy `.env.example` to `.env`. Keep Django in debug mode locally. The SQLite database and in-memory email/cache backends are development-only.
2. Start the API from `backend`:

   ```powershell
   .\.venv\Scripts\python.exe -m pip install -r requirements.txt
   .\.venv\Scripts\python.exe manage.py migrate
   .\.venv\Scripts\python.exe manage.py runserver
   ```

3. Start the web app from `apps/web`:

   ```powershell
   npm install
   $env:NEXT_PUBLIC_API_URL = "http://localhost:8000"
   npm run dev
   ```

   Browse to `http://localhost:3000`. Verification and password-reset emails are held in Django's in-memory email backend in debug mode; configure SMTP to receive them.

4. Start the mobile app from `apps/mobile`:

   ```powershell
   npm install
   $env:EXPO_PUBLIC_API_URL = "http://localhost:8000"
   npx expo start
   ```

   For an Android emulator, set the API URL to `http://10.0.2.2:8000`. Mobile refresh credentials are stored with Expo SecureStore; access tokens remain in memory.

## API

All versioned endpoints use `/api/v1/`.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/auth/csrf/` | Bootstrap the web CSRF token |
| POST | `/auth/register/` | Create an unverified account and send email verification |
| POST | `/auth/login/` | Return a short-lived access token |
| POST | `/auth/logout/` | Revoke the refresh token |
| POST | `/auth/refresh/` | Rotate the refresh token |
| POST | `/auth/verify-email/` | Verify an email address |
| POST | `/auth/resend-verification/` | Request another verification link |
| POST | `/auth/forgot-password/` | Request a password-reset link |
| POST | `/auth/reset-password/` | Reset password and revoke outstanding refresh tokens |
| GET, PATCH | `/auth/me/` | Read or update the authenticated profile |
| GET, POST | `/farms/` | List accessible farms or create one |
| GET, PUT, PATCH, DELETE | `/farms/{id}/` | Read or manage an authorized farm |
| GET, POST | `/crops/` | List accessible crop records or add one to a manageable farm |
| GET, PUT, PATCH, DELETE | `/crops/{id}/` | Read or manage an authorized crop record |

Web refresh tokens are Secure (outside debug), HttpOnly, SameSite=Lax cookies scoped to `/api/v1/auth/`; web access tokens are memory-only. Web cookie-authenticated POST requests require CSRF validation. Mobile requests use `client_type: "mobile"` and return refresh credentials in the response for SecureStore persistence. Never log credentials or token values.

Farm queries are scoped to the signed-in user and farm membership. Farm members can read; only farm admins can modify. Crop records inherit their farm's access scope, and crop creation or changes require farm-admin access to the associated farm. Global super-admin access is limited to privileged accounts provisioned by trusted staff.

## Production configuration

Do not deploy with the example values. Configure:

- A strong `DJANGO_SECRET_KEY`, `DJANGO_DEBUG=False`, explicit `DJANGO_ALLOWED_HOSTS`, and HTTPS `CORS_ALLOWED_ORIGINS` and `CSRF_TRUSTED_ORIGINS`. Production settings fail closed when these are missing or unsafe.
- PostgreSQL (`DB_ENGINE=postgresql` and `POSTGRES_*` settings) and shared Redis (`REDIS_URL`) for database persistence and distributed rate limits.
- SMTP settings (`EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, TLS/SSL choice, and `DEFAULT_FROM_EMAIL`) so verification and reset messages can be delivered. Production rejects console and in-memory email backends.
- `FRONTEND_URL` and web/mobile API URLs for the deployed origins. The mobile app's server API URL must be reachable from the device.
- Organization-approved Terms of Service and Privacy Notice. The current policy pages are starter copy and explicitly require legal review before public launch.

## Public deployment on a VPS

The production stack uses Docker Compose, PostgreSQL, private-network Redis, Gunicorn, a standalone Next.js image, and Caddy for automatic HTTPS. Point DNS A/AAAA records for `FRONTEND_DOMAIN` and `API_DOMAIN` to a Linux VPS and allow inbound TCP ports 80 and 443 (plus UDP 443 for HTTP/3).

1. Copy `deployment/production.env.example` to `deployment/production.env`, set both domains, and fill in real database, Django, and SMTP secrets. Generate a Django secret with:

   ```powershell
   python -c "import secrets; print(secrets.token_urlsafe(64))"
   ```

   `deployment/production.env` is gitignored. Never commit or share it.

2. From the repository root, validate the Compose configuration and start the stack:

   ```powershell
   docker compose --env-file deployment/production.env -f docker-compose.production.yml config
   docker compose --env-file deployment/production.env -f docker-compose.production.yml up -d --build
   ```

   The backend applies migrations and collects static assets before Gunicorn starts. Caddy requests TLS certificates after DNS resolves to the VPS.

3. Create the initial Django administrator:

   ```powershell
   docker compose --env-file deployment/production.env -f docker-compose.production.yml exec backend python manage.py createsuperuser
   ```

4. Configure mobile release builds with `EXPO_PUBLIC_API_URL=https://<your API domain>` before building the app. Review the starter Terms and Privacy pages before inviting users.

Back up PostgreSQL regularly and test restores. The production database and Redis are not published on host ports; the production configuration is designed for a single VPS, not horizontal scaling.

Create a PostgreSQL backup from the repository root with:

```powershell
docker compose --env-file deployment/production.env -f docker-compose.production.yml exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' > agrinest-backup.sql
```

The app is prepared for deployment, but **not publicly deployed**: this workspace has no VPS access, DNS control, or production SMTP credentials. Docker is also unavailable in this development environment, so container images and the Compose deployment could not be built or launched here.

The root `docker-compose.yml` remains for local PostgreSQL/Redis-backed development. The public stack is `docker-compose.production.yml`.

Apply migrations before starting the API when running it outside the production Compose stack:

```powershell
cd backend
.\.venv\Scripts\python.exe manage.py migrate
```

## Validation

```powershell
cd backend
.\.venv\Scripts\python.exe manage.py test apps.accounts apps.farms apps.crops
.\.venv\Scripts\python.exe manage.py check

cd ..\apps\web
npm run lint
npm run build

cd ..\mobile
npx tsc --noEmit
```
