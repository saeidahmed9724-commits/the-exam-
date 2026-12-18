import path from 'path';
import crypto from 'crypto';
import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function localDevApiPlugin(env: Record<string, string>): Plugin {
  const loginAttempts = new Map<string, { count: number; resetAt: number }>();
  const devSecret = env.ADMIN_SESSION_SECRET || env.ADMIN_PASSCODE || 'dev-only-passcode-change-me';

  return {
    name: 'local-dev-api-middleware',
    configureServer(server) {
      server.middlewares.use('/api/visit', (req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'POST') return next();
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        const rawFwd = req.headers?.['x-forwarded-for'];
        const fwdIp = typeof rawFwd === 'string' ? rawFwd.split(',')[0]?.trim() : '';
        const ip = fwdIp || String(req.socket?.remoteAddress || '127.0.0.1');
        res.statusCode = 200;
        res.end(
          JSON.stringify({
            ok: true,
            ip,
            country: 'EG',
            city: 'Localhost',
            receivedAt: new Date().toISOString(),
          })
        );
      });

      server.middlewares.use('/api/admin', (req, res, next) => {
        if (req.method !== 'POST') return next();
        let raw = '';
        req.on('data', (chunk) => {
          raw += chunk;
        });
        req.on('end', () => {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          try {
            const body = JSON.parse(raw || '{}');
            const ip = String(req.socket?.remoteAddress || 'local');
            const expectedPass = env.ADMIN_PASSCODE || 'dev-only-passcode-change-me';

            if (body.action === 'login') {
              const now = Date.now();
              const cur = loginAttempts.get(ip);
              if (cur && now < cur.resetAt && cur.count >= 8) {
                res.statusCode = 429;
                res.end(
                  JSON.stringify({
                    ok: false,
                    error: 'تم حظر المحاولات مؤقتاً، حاول بعد 10 دقائق.',
                  })
                );
                return;
              }
              const supplied = String(body.passcode || '').trim();
              const a = Buffer.from(supplied);
              const b = Buffer.from(expectedPass);
              const ok = a.length === b.length && crypto.timingSafeEqual(a, b);
              if (!ok) {
                const count = !cur || now > cur.resetAt ? 1 : cur.count + 1;
                loginAttempts.set(ip, { count, resetAt: now + 10 * 60_000 });
                res.statusCode = 401;
                res.end(JSON.stringify({ ok: false, error: 'كلمة المرور خاطئة' }));
                return;
              }
              loginAttempts.delete(ip);
              const exp = now + 12 * 60 * 60 * 1000;
              const nonce = crypto.randomBytes(12).toString('hex');
              const sig = crypto
                .createHmac('sha256', devSecret)
                .update(`${exp}.${nonce}`)
                .digest('hex');
              res.statusCode = 200;
              res.end(JSON.stringify({ ok: true, token: `${exp}.${nonce}.${sig}` }));
              return;
            }

            if (body.action === 'send_push' || body.action === 'verify') {
              res.statusCode = 200;
              res.end(JSON.stringify({ ok: true, oneSignalSent: false }));
              return;
            }

            res.statusCode = 400;
            res.end(JSON.stringify({ ok: false, error: 'طلب غير صالح' }));
          } catch {
            res.statusCode = 400;
            res.end(JSON.stringify({ ok: false, error: 'طلب غير صالح' }));
          }
        });
      });

      server.middlewares.use('/api/ai', (req, res, next) => {
        if (req.method !== 'POST') return next();
        let raw = '';
        req.on('data', (chunk) => {
          raw += chunk;
        });
        req.on('end', () => {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          try {
            const body = JSON.parse(raw || '{}');
            if (body.action === 'feedback') {
              res.statusCode = 200;
              res.end(
                JSON.stringify({
                  text: `الإجابة الصحيحة: ${body.correctAnswerText || ''}\nليه؟ لأن هذا هو التعريف الصحيح للمفهوم المذكور في السؤال.`,
                })
              );
              return;
            }
            if (body.action === 'grade_essays' && Array.isArray(body.items)) {
              res.statusCode = 200;
              res.end(
                JSON.stringify({
                  grades: body.items.map((it: any) => ({
                    questionId: it.id,
                    score: String(it.studentAnswer || '').trim().length > 3 ? 10 : 0,
                  })),
                })
              );
              return;
            }
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'بيانات غير صالحة' }));
          } catch {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'بيانات غير صالحة' }));
          }
        });
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    server: {
      port: 3000,
      host: '0.0.0.0',
    },
    plugins: [react(), localDevApiPlugin(env)],
    build: {
      emptyOutDir: true,
      rollupOptions: {
        output: {
          manualChunks: {
            'vendor-react': ['react', 'react-dom'],
            'vendor-supabase': ['@supabase/supabase-js'],
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
  };
});
