/**
 * Local stand-in for the Resend API during e2e (D-02). The preview-mode test server points
 * RESEND_API_URL here. Stateless per request:
 *  - POST /emails       records the email; replies 500 when the subject contains "force-fail",
 *                       otherwise 200 { id } like Resend.
 *  - GET  /__emails?q=  emails whose subject or text contains q (for assertions).
 *  - GET  /__health     readiness probe for Playwright.
 * Requires the dummy Authorization header the test server sends. Never contacts the network.
 */
import http from 'node:http';
import crypto from 'node:crypto';

const port = Number(process.argv[2] || process.env.MOCK_RESEND_PORT || 3999);
const emails = [];

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${port}`);
  const send = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  if (req.method === 'GET' && url.pathname === '/__health') return send(200, { ok: true });
  if (req.method === 'GET' && url.pathname === '/__emails') {
    const q = url.searchParams.get('q') ?? '';
    return send(200, { items: emails.filter((e) => `${e.subject}\n${e.text}`.includes(q)) });
  }
  if (req.method === 'POST' && url.pathname === '/emails') {
    if (!/^Bearer \S+/.test(req.headers.authorization ?? '')) return send(401, { message: 'Missing API key' });
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        return send(400, { message: 'Bad JSON' });
      }
      if (String(body.subject ?? '').includes('force-fail')) return send(500, { message: 'Simulated Resend failure' });
      const id = crypto.randomUUID();
      emails.push({ id, ...body });
      return send(200, { id });
    });
    return;
  }
  send(404, { message: 'Not found' });
});

server.listen(port, '127.0.0.1', () => process.stdout.write(`[mock-resend] listening on ${port}\n`));
