# NovaProxy

A small Node.js web-preview proxy with an HTML frontend. It is intentionally **not** an unrestricted/open proxy.

## Requirements
- Node.js 20 or newer
- A network connection to the public websites you explicitly allow

## Run it

```bash
npm start
```

Then open http://localhost:3000.

By default, only `example.com` and `www.example.com` are allowed. Configure additional exact hostnames before starting:

**Windows PowerShell**
```powershell
$env:PROXY_ALLOWED_HOSTS="example.com,www.example.com,developer.mozilla.org"
npm start
```

**macOS / Linux**
```bash
PROXY_ALLOWED_HOSTS="example.com,www.example.com,developer.mozilla.org" npm start
```

Use hostnames only (no scheme, path, wildcard, or port). The server checks DNS results and rejects private/local IP ranges, pins the upstream connection to a resolved public address, and does not follow redirects.

## Important limitations
- This is a limited preview tool, not a general-purpose proxy, VPN, anonymity service, or access-control bypass.
- Many sites block iframe embedding or require scripts, cookies, authentication, or additional assets. Active scripts are disabled in the preview for safety.
- Redirects are intentionally not followed. Add and enter an approved destination host directly.
- Do not expose this server to the public internet without adding authentication, rate limits, logging, and a deployment security review.
- Only use it with websites and networks you are authorized to access.
