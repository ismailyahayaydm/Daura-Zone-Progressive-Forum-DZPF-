export default function handler(req: any, res: any) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  res.status(200).json({
    status: 'ok',
    service: 'dzpf-platform',
    runtime: 'vercel',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
  });
}
