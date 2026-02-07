# Norats Template Kit Clone (Next.js)

This project is a local Next.js wrapper around a full static clone of the Norats template kit.

## Tech Stack

- Next.js 15
- React 18
- Static HTML/CSS/JS assets under `public/`

## What Is Included

- Local template pages:
  - `/template-kit/home/`
  - `/template-kit/about-us/`
  - `/template-kit/services/`
  - `/template-kit/service-details/`
  - `/template-kit/projects/`
  - `/template-kit/pricing/`
  - `/template-kit/team/`
  - `/template-kit/help-center/`
  - `/template-kit/404/`
  - `/template-kit/contact-us/`
- All runtime assets stored locally in `public/assets/`
- Dynamic route handler for template pages: `app/template-kit/[slug]/page.js`
- Clone script: `clone-site.mjs` (rebuilds local pages/assets)

## Project Structure

```text
app/
  layout.js
  page.js
  template-kit/
    [slug]/page.js
    home/page.js
public/
  assets/
  template-kit/
    <page>/index.html
clone-site.mjs
```

## Run Locally

```bash
npm install
npm run dev
```

Open: `http://localhost:3000`

## Production Build

```bash
npm run build
npm run start
```

## Rebuild the Local Clone

```bash
node clone-site.mjs
```

This refreshes cloned pages and assets inside `public/template-kit` and `public/assets`.
