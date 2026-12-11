const { loadEnv } = require("./_lib/env");
const { sendJson } = require("./_lib/http");

function isPrivateServerKey(token) {
  const val = String(token || "").trim();
  if (!val) return false;
  if (val.startsWith("sb_secret_")) return true;
  try {
    const parts = val.split(".");
    if (parts.length !== 3) return false;
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return payload && payload.role === "service_role";
  } catch (_) {
    return false;
  }
}

module.exports = async function handler(req, res) {
  loadEnv();

  if (req.method !== "GET") {
    return sendJson(res, 405, { error: "Method not allowed" });
  }

  const supabaseUrl = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
  const explicitAnon = (process.env.SUPABASE_ANON_KEY || "").trim();
  const fallbackKey = (process.env.SUPABASE_KEY || "").trim();
  const supabaseAnonKey = explicitAnon || (isPrivateServerKey(fallbackKey) ? "" : fallbackKey);

  return sendJson(res, 200, {
    supabaseUrl,
    supabaseAnonKey,
  });
};

