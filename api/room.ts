export default async function handler(req: any, res: any) {
  return res.status(501).json({ ok: false, error: 'not_ready' });
}
