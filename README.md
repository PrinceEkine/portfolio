# Prince Dagogo Ekine — Portfolio

Static portfolio site with a Qwen Plus-powered AI chatbot and a Resend-powered
contact form, both served via Netlify Functions.

## Stack

- Static HTML/CSS/JS (no build step for the frontend) with an editorial,
  product-led design system (Manrope, Instrument Serif, JetBrains Mono),
  light/dark theme toggle and real project screenshots in `images/projects/`
- Portrait in the About section (`images/profile.jpg`) and the Prince logo
  mark in the navigation and footer (`images/prince-logo.webp`), both
  optimised from the original source artwork
- Progressive 3D background (`js/scene3d.js`): a Three.js character-at-desk
  scene using the local models in `images/avatar/` and vendored Three.js in
  `js/vendor/three/`. It fades in behind the page on desktop only, is skipped
  on mobile, reduced-motion, Save-Data and slow connections, and fails
  silently to the normal page background
- Netlify Functions (Node, `netlify/functions/`) for anything that needs a
  secret API key
- [Qwen Plus](https://www.alibabacloud.com/help/en/model-studio/) (DashScope
  OpenAI-compatible API) for the chatbot
- [Resend](https://resend.com) for transactional email (contact form + chatbot
  lead notifications)

## Local development

```bash
npm install -g netlify-cli   # if you don't have it
npm install
netlify dev
```

`netlify dev` serves the static site and runs the functions locally at
`/.netlify/functions/*`, reading env vars from a local `.env` file (see
below) or `netlify env:*` if the site is linked to Netlify.

## Environment variables

Set these in **Netlify → Site configuration → Environment variables** (or in
a local `.env` file, which is gitignored, for `netlify dev`):

| Variable            | Required | Description                                                                                     |
|---------------------|----------|---------------------------------------------------------------------------------------------------|
| `QWEN_API_KEY`      | Yes      | Your DashScope (Qwen) API key, used by `netlify/functions/chat.js`.                              |
| `QWEN_BASE_URL`     | No       | Defaults to `https://dashscope-intl.aliyuncs.com/compatible-mode/v1`. Use the mainland China endpoint (`https://dashscope.aliyuncs.com/compatible-mode/v1`) if your key is a mainland account. |
| `QWEN_MODEL`        | No       | Defaults to `qwen-plus`.                                                                          |
| `RESEND_API_KEY`    | Yes      | Your Resend API key, used by `netlify/functions/contact.js` and lead notifications in `chat.js`. |
| `RESEND_FROM_EMAIL` | No       | Verified sender, e.g. `Portfolio <hello@yourdomain.com>`. Defaults to Resend's shared test sender (`onboarding@resend.dev`), which works for testing but you should verify your own domain in Resend for production. |
| `CONTACT_EMAIL`     | No       | Where contact-form submissions and chatbot leads are sent. Defaults to `princedagogoekine@gmail.com`. |

None of these keys are ever exposed to the browser — they're only read inside
the Netlify Functions, which run server-side.

## Deploying

1. Push this repo to GitHub (already done) and connect it in Netlify as a new
   site ("Import an existing project").
2. Build settings are already defined in `netlify.toml` (publish dir `.`,
   functions dir `netlify/functions`).
3. Add the environment variables above in the Netlify dashboard.
4. Deploy. The chatbot widget and contact form will start working once
   `QWEN_API_KEY` and `RESEND_API_KEY` are set.

### Keeping GitHub Pages live too

GitHub Pages can still serve the static site — it just can't run the
functions (no way to store secrets there). `js/config.js` handles this: it
points chatbot/contact-form requests at your Netlify site whenever the page
isn't already being served from `*.netlify.app` (the Netlify functions send
permissive CORS headers, so cross-origin calls from GitHub Pages work fine).

To enable it:

1. Deploy to Netlify as above and note your site's URL (Site configuration →
   Domain management), e.g. `https://princeekine-portfolio.netlify.app`.
2. Edit `js/config.js` and replace `NETLIFY_SITE_URL` with that URL, then
   commit and push.
3. In the GitHub repo, go to **Settings → Pages** and set Source to "Deploy
   from a branch", branch `main`, folder `/ (root)`. GitHub Pages will then
   serve the site at `https://princeekine.github.io/portfolio/`, with the
   chatbot and contact form calling out to Netlify in the background.

## Features

- **Product-led portfolio layout**: an editorial hero with real product
  screenshots, varied full-width and paired project layouts, category
  filters, and clear status badges (AgentGuard is marked **Under
  Development**). It is responsive across desktop, laptop, tablet and mobile,
  with a light/dark theme toggle, reduced-motion support, the Prince logo
  mark and a portrait in the About section. On desktop a dimmed 3D scene
  (character at a desk) sits behind the hero and content as an ambient
  background, with a scrim and translucent section surfaces keeping copy and
  product shots dominant.
- **Curated project gallery**: eight featured projects in a manual order, each
  with a real screenshot of its deployed site stored in `images/projects/`,
  verified stack tags, and links to the live product (Google Play links only
  for the two apps that are published there). Captures are generated with
  Playwright against the live URLs (never mockups or placeholders); GitHub is
  presented as an additional discovery destination rather than an
  auto-populated card list.
- **AI chatbot** (bottom-right widget): answers visitor questions about
  Prince's skills, experience, and projects using a portfolio-specific system
  prompt, backed by Qwen Plus. If a visitor shares an email in the chat, an
  automatic lead notification is emailed via Resend.
- **Contact form**: submissions are sent server-side via Resend instead of
  the client-side EmailJS widget that was previously used.

## Refreshing project screenshots

The project-card images are real captures of the deployed projects, saved at
1440x900 (16:10) in `images/projects/`. To recapture all eight from their live
URLs:

```bash
npm install
npm run screenshots
```

Or recapture selected projects:

```bash
npm run screenshots -- disbux ophixe
```

The script uses `playwright-core` with a locally installed Chrome, Edge or
Chromium (set `CHROME_PATH` if it is not in a standard location), waits for
network idle, fonts, images and scroll-triggered animations, rejects renders
with missing images or failed assets, retries up to three attempts per
project, optimises the
PNG with `sharp`, and never substitutes placeholders. It also updates
`images/projects/manifest.json` with each screenshot's source URL, dimensions,
byte size, SHA-256 hash and capture time.
