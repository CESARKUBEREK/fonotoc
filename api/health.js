// GET /api/health — TEMPORAL: qué variables existen en este despliegue (solo sí/no, nunca valores).
const NAMES = ['STRIPE_SECRET_KEY', 'STRIPE_PUBLISHABLE_KEY', 'STRIPE_WEBHOOK_SECRET', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'];
export default {
  fetch() {
    const vars = Object.fromEntries(NAMES.map((n) => [n, Boolean(process.env[n])]));
    const similar = Object.keys(process.env).filter((k) => /SUPABASE|STRIPE/.test(k) && !NAMES.includes(k));
    return Response.json({
      env: process.env.VERCEL_ENV || null,
      commit: (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 7),
      vars,
      similarNames: similar,
      stripeMode: (process.env.STRIPE_SECRET_KEY || '').slice(0, 8).replace(/[^a-z_]/g, ''),
    }, { headers: { 'Cache-Control': 'no-store' } });
  },
};
