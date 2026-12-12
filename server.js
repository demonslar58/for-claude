const http = require("node:http");
const https = require("node:https");
const dns = require("node:dns").promises;
const net = require("node:net");
const path = require("node:path");
const fs = require("node:fs");

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, "public");
const allowedHosts = new Set(
  (process.env.PROXY_ALLOWED_HOSTS || "example.com,www.example.com")
    .split(",").map(s => s.trim().toLowerCase()).filter(Boolean)
);

function isPublicAddress(address) {
  const family = net.isIP(address);
  if (family === 4) {
    const p = address.split(".").map(Number);
    return !(p[0] === 0 || p[0] === 10 || p[0] === 127 ||
      p[0] >= 224 || (p[0] === 169 && p[1] === 254) ||
      (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
      (p[0] === 192 && p[1] === 168) ||
      (p[0] === 100 && p[1] >= 64 && p[1] <= 127));
  }
  if (family === 6) {
    const a = address.toLowerCase();
    return a === "::1" ? false :
      !(a.startsWith("fc") || a.startsWith("fd") || a.startsWith("fe8") ||
        a.startsWith("fe9") || a.startsWith("fea") || a.startsWith("feb") ||
        a.startsWith("::ffff:127.") || a === "::");
  }
  return false;
}

async function validateTarget(raw) {
  let u;
  try { u = new URL(raw); } catch { throw new Error("Enter a valid full URL."); }
  if (!["http:", "https:"].includes(u.protocol)) throw new Error("Only HTTP and HTTPS URLs are supported.");
  if (u.username || u.password) throw new Error("URLs containing credentials are not allowed.");
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (net.isIP(host)) throw new Error("IP-address targets are not allowed.");
  if (!allowedHosts.has(host)) throw new Error(`Host not allowed. Add ${host} to PROXY_ALLOWED_HOSTS in your environment.`);
  const records = await dns.lookup(host, { all: true, verbatim: true });
  if (!records.length || records.some(r => !isPublicAddress(r.address))) {
    throw new Error("The target resolves to a non-public or unavailable address.");
  }
  return { url: u, address: records[0].address, family: records[0].family };
}

function requestPinned(target) {
  return new Promise((resolve, reject) => {
    const { url, address, family } = target;
    const transport = url.protocol === "https:" ? https : http;
    const req = transport.request(url, {
      method: "GET",
      timeout: 12000,
      headers: {
        "User-Agent": "NovaProxy/1.0 (allowlisted preview)",
        "Accept": "text/html,text/plain,text/css,image/*"
      },
      lookup: (_hostname, _options, callback) => callback(null, address, family)
    }, res => resolve(res));
    req.on("timeout", () => req.destroy(new Error("Upstream request timed out.")));
    req.on("error", reject);
    req.end();
  });
}

const server = http.createServer(async (req, res) => {
  const pathname = new URL(req.url, `http://${req.headers.host || "localhost"}`).pathname;

  if (pathname === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ ok: true, allowlistedHosts: [...allowedHosts] }));
  }

  if (pathname === "/proxy") {
    if (req.method !== "GET") {
      res.writeHead(405, { Allow: "GET" }); return res.end("Method not allowed");
    }
    try {
      const incoming = new URL(req.url, `http://${req.headers.host || "localhost"}`);
      const target = await validateTarget(incoming.searchParams.get("url") || "");
      const upstream = await requestPinned(target);

      // Do not follow redirects: each destination must be explicitly entered and validated.
      if (upstream.statusCode >= 300 && upstream.statusCode < 400) {
        upstream.resume();
        res.writeHead(502, { "Content-Type": "text/plain; charset=utf-8" });
        return res.end("This preview proxy does not follow redirects. Open the destination URL directly if it is on the allowlist.");
      }

      const type = String(upstream.headers["content-type"] || "application/octet-stream");
      const permitted = /^(text\/html|text\/plain|text\/css|image\/(png|jpeg|gif|webp|svg\+xml))\b/i.test(type);
      if (!permitted) {
        upstream.resume();
        res.writeHead(415, { "Content-Type": "text/plain; charset=utf-8" });
        return res.end("This preview supports HTML, text, CSS, and common image formats only.");
      }

      res.writeHead(upstream.statusCode || 200, {
        "Content-Type": type,
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
        "Content-Security-Policy": "sandbox; default-src 'none'; img-src data: https: http:; style-src 'unsafe-inline' https: http:; base-uri 'none'; form-action 'none'",
        "Cache-Control": "no-store"
      });
      upstream.pipe(res);
    } catch (err) {
      res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(err.message || "Proxy request failed.");
    }
    return;
  }

  const file = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  const full = path.resolve(PUBLIC_DIR, file);
  if (!full.startsWith(PUBLIC_DIR + path.sep) && full !== path.join(PUBLIC_DIR, "index.html")) {
    res.writeHead(403); return res.end("Forbidden");
  }
  fs.readFile(full, (err, data) => {
    if (err) { res.writeHead(404); return res.end("Not found"); }
    const ext = path.extname(full);
    const mime = ext === ".html" ? "text/html; charset=utf-8" :
      ext === ".css" ? "text/css; charset=utf-8" :
      ext === ".js" ? "text/javascript; charset=utf-8" : "application/octet-stream";
    res.writeHead(200, { "Content-Type": mime, "X-Content-Type-Options": "nosniff" });
    res.end(data);
  });
});

server.listen(PORT, () => {
  console.log(`NovaProxy running at http://localhost:${PORT}`);
  console.log(`Allowed hosts: ${[...allowedHosts].join(", ") || "(none)"}`);
});
