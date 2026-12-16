// The web app manifest, served from a function so the installed app's start_url can
// carry the gate key without the key ever sitting in the public repository.
// Trade-off, stated plainly to the owner: anyone who requests this URL can read the key.

export default function handler(req: any, res: any) {
  const key = process.env.APP_GATE_KEY || '';
  const startUrl = key ? '/?k=' + encodeURIComponent(key) : '/';

  const manifest = {
    id: '/',
    name: 'EXAM COMMUNITY — الامتحان',
    short_name: 'الامتحان',
    description: 'تطبيق مجتمع الامتحان: المذاكرة، الكويزات، التحديات، والكالجندر.',
    lang: 'ar',
    dir: 'rtl',
    start_url: startUrl,
    scope: '/',
    display: 'standalone',
    display_override: ['standalone', 'minimal-ui'],
    orientation: 'portrait',
    background_color: '#0D0102',
    theme_color: '#0D0102',
    categories: ['education'],
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };

  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, must-revalidate');
  return res.status(200).json(manifest);
}
