const { loadEnv } = require("./_lib/env");
const { readJsonBody, sendJson } = require("./_lib/http");
const { callAI } = require("./_lib/ai");

module.exports = async function handler(req, res) {
  loadEnv();

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    return res.end();
  }
  if (req.method !== "POST") {
    return sendJson(res, 405, { error: "Method not allowed" });
  }

  try {
    const body = await readJsonBody(req);
    const system = String(body.system || "");
    const message = String(body.message || "").trim();
    const model = String(body.model || "");

    if (!message) {
      return sendJson(res, 400, { error: "Missing 'message' in request body." });
    }

    const text = await callAI({ system, message, model });
    return sendJson(res, 200, { text });
  } catch (err) {
    return sendJson(res, 500, { error: err.message || "Analysis failed." });
  }
};

