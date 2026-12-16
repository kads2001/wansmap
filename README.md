# KADS Digital — Website Analytics & SEO Management Platform

A production-ready, multi-client website analytics, lead conversion tracking, and technical SEO management platform built for **KADS Digital Solutions**.

## Architecture

- **Frontend**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Recharts
- **Backend**: Next.js API Routes with Zod input validation, sliding-window rate limiting, AES-256-GCM OAuth token encryption, and JWT (`jose`) HTTP-only session auth + RBAC
- **Database**:
  - **Production**: Supabase PostgreSQL (`DATABASE_URL=postgresql://...`) with Row Level Security policies in `supabase/migrations/001_initial_schema.sql`
  - **Local Development**: Zero-config SQLite via Node 24 built-in `node:sqlite` (`.data/kads.db`)
- **Tracking Engine**: Lightweight `public/tracker.js` compatible with HTML, WordPress, React, and Next.js SPAs

---

## 1. Installation

```bash
npm install
cp .env.example .env.local
```

Edit `.env.local` and set `AUTH_SECRET` and `ENCRYPTION_SECRET`.

### Run Locally
```bash
npm run dev
```
Open `http://localhost:3000` and create your initial Agency Admin account.

### Production Build
```bash
npm run build
npm start
```

---

## 2. Supabase PostgreSQL Setup (Production)

1. Create a Supabase project.
2. Run `supabase/migrations/001_initial_schema.sql` in the Supabase SQL Editor.
3. Set `DATABASE_URL` in your production environment variables to your Supabase Postgres connection string.

---

## 3. Google OAuth2 Setup (GA4 & Search Console)

1. Open [Google Cloud Console](https://console.cloud.google.com/).
2. Enable **Google Analytics Data API** and **Google Search Console API**.
3. Create **OAuth 2.0 Client ID** credentials (Web Application).
4. Add Authorized Redirect URI:
   - Local: `http://localhost:3000/api/integrations/google/callback`
   - Production: `https://YOUR-DOMAIN.com/api/integrations/google/callback`
5. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI` in `.env.local`.

---

## 4. Tracking Script Installation (Client Websites)

Add the generated snippet from **Clients & Websites** before `</head>` on any HTML, WordPress, React, or Next.js site:

```html
<script async src="https://YOUR-DOMAIN.com/tracker.js" data-site-id="YOUR_UNIQUE_SITE_ID"></script>
```

### Section-Level & Consent Tracking
- Add `data-track-section="services"` (or `about`, `contact`, etc.) to track section views and clicks.
- For GDPR strict consent mode, add `data-consent-required="true"` and call `window.kadsConsentGrant()` when the user accepts cookies.
- For AJAX forms, call `window.kadsTrackConversion('form_success', { formId: 'contact-form' })` upon server confirmation.

---

## 5. Deployment

Deploy directly to Vercel, Railway, Render, or any Node 22/24+ host:
1. Set all environment variables from `.env.example`.
2. Ensure `NEXT_PUBLIC_APP_URL` and `GOOGLE_REDIRECT_URI` match your production domain.
3. Run `npm run build && npm start`.
