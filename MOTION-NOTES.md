# Motion & fixes

## Added
- Screen transition: every step is wrapped in `.step-stage` (App.tsx, keyed by step; the three exam sections share one key so exam state is not reset). Style in `index.css`.
- Cursor spotlight on `.glass-card` / `.light-feature-tile` (desktop mouse only) and press ripple on `.main-cta-btn` / `.neon-glow-btn-primary`. Both live in `utils/motion.ts`, started from `index.tsx`, and are skipped when the user prefers reduced motion.
- Exam: moving highlight on the progress bar, and the timer number ticks each second during the last quarter of the time.
- Visible keyboard focus ring on all interactive elements.

## Fixed
- `node_modules` was a 1-byte file in the repo, which makes `npm install` fail. Removed.
- `AdminPanel.tsx`: `subjectTitleFor` was called without `siteSettings` (2 places), so the push notification for new PDFs/videos got the wrong subject name. TypeScript now passes with no errors.
- `index.html` loaded `/index.css` again with a raw `<link>` although `index.tsx` already imports it. Removed the duplicate.

## Not included
- `dist/` (stale build; Vercel runs `npm ci && npm run build`).
