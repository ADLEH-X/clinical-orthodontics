/**
 * OrthoClinical (Offline Edition) — Zero-Dependency Local HTTP Server
 * Serves the offline clinical orthodontics web app on http://localhost:3040
 * (Uses port 3040 by default so it can run alongside Ortho Papers on port 3000)
 */

const http = require("http");
const fs = require("fs");
const path = require("path");
const { exec } = require("child_process");

const PORT = process.env.PORT || 3040;
const ROOT = __dirname;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon"
};

const smartSearchHandler = require("./api/smart-search");

function attachResponseHelpers(res) {
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (payload) => {
    if (!res.headersSent) {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
    }
    res.end(JSON.stringify(payload));
    return res;
  };
  return res;
}

const server = http.createServer((req, res) => {
  const safeUrl = decodeURIComponent((req.url || "/").split("?")[0]);
  if (safeUrl === "/api/smart-search") {
    Promise.resolve(smartSearchHandler(req, attachResponseHelpers(res))).catch((err) => {
      if (!res.headersSent) {
        attachResponseHelpers(res).status(500).json({ error: { message: err?.message || "Server error" } });
      }
    });
    return;
  }
  const relPath = safeUrl === "/" ? "index.html" : safeUrl.replace(/^\/+/, "");
  const filePath = path.join(ROOT, relPath);

  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const isFont = ext === ".woff2";
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
      "Cache-Control": isFont ? "public, max-age=31536000, immutable" : "no-cache"
    });
    res.end(data);
  });
});

server.listen(PORT, () => {
  const url = `http://localhost:${PORT}`;
  console.log(`\n========================================================`);
  console.log(`  OrthoClinical (Offline Edition) running at: ${url}`);
  console.log(`========================================================\n`);
  if (process.argv.includes("--open")) {
    exec(`start "" "${url}"`);
  }
});
