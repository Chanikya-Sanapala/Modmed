const http = require("http");
const fs = require("fs");
const path = require("path");
const { loadEnv } = require("./api/_lib/env");

loadEnv();

const PORT = parseInt(process.env.PORT || "3000", 10);
const ROOT = __dirname;
const INDEX_HTML_PATH = path.join(ROOT, "index.html");

const API_ROUTES = {
  "/api/config": require("./api/config"),
  "/api/login": require("./api/login"),
  "/api/aranalyze": require("./api/aranalyze"),
  "/api/goals-compute": require("./api/goals-compute"),
  "/api/goals-ai-assist": require("./api/goals-ai-assist"),
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const pathname = url.pathname;

  if (pathname === "/favicon.ico") {
    res.statusCode = 204;
    return res.end();
  }

  if (API_ROUTES[pathname]) {
    try {
      await API_ROUTES[pathname](req, res);
    } catch (err) {
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(JSON.stringify({ error: err.message || "Internal server error" }));
      }
    }
    return;
  }

  if (req.method === "GET" && (pathname === "/" || pathname === "/index.html")) {
    fs.readFile(INDEX_HTML_PATH, (err, content) => {
      if (err) {
        res.statusCode = 500;
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        return res.end("Failed to load index.html");
      }
      res.statusCode = 200;
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(content);
    });
    return;
  }

  res.statusCode = 404;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify({ error: "Not found" }));
});

server.listen(PORT, () => {
  const hasEnv = fs.existsSync(path.join(ROOT, ".env"));
  console.log(`Team EGO running at http://localhost:${PORT}`);
  if (!hasEnv) {
    console.log("Note: .env not found yet — copy .env.example to .env and add your credentials.");
  }
});

