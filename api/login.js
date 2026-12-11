const crypto = require("crypto");
const { loadEnv } = require("./_lib/env");
const { readJsonBody, sendJson } = require("./_lib/http");
const { sbSelect, getSupabaseConfig } = require("./_lib/supabase");

function safeEqualText(a, b) {
  const bufA = Buffer.from(String(a), "utf8");
  const bufB = Buffer.from(String(b), "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyPassword(inputPassword, storedPassword) {
  if (typeof storedPassword !== "string" || !storedPassword) return false;
  if (storedPassword.startsWith("sha256:")) {
    const expected = storedPassword.slice("sha256:".length).toLowerCase();
    const actual = crypto.createHash("sha256").update(inputPassword, "utf8").digest("hex");
    return safeEqualText(actual, expected);
  }
  return safeEqualText(inputPassword, storedPassword);
}

function findEnvUser(username) {
  const rawJson = (process.env.AUTH_USERS_JSON || "").trim();
  if (rawJson) {
    const parsed = JSON.parse(rawJson);
    if (Array.isArray(parsed)) {
      return (
        parsed.find(
          (u) => u && String(u.username || "").toLowerCase() === username.toLowerCase()
        ) || null
      );
    }
    if (parsed && typeof parsed === "object") {
      const key = Object.keys(parsed).find(
        (k) => k.toLowerCase() === username.toLowerCase()
      );
      if (key) {
        const entry = parsed[key];
        return typeof entry === "string"
          ? { username: key, password: entry }
          : { username: key, ...entry };
      }
    }
    return null;
  }

  const singleUser = (process.env.APP_USERNAME || "").trim();
  const singlePass = process.env.APP_PASSWORD || "";
  if (singleUser && singlePass) {
    if (singleUser.toLowerCase() === username.toLowerCase()) {
      return {
        username: singleUser,
        password: singlePass,
        display_name: process.env.APP_DISPLAY_NAME || singleUser,
        role: process.env.APP_ROLE || "admin",
      };
    }
    return null;
  }

  return undefined; // indicates env auth is not configured
}

module.exports = async function handler(req, res) {
  loadEnv();

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    return res.end();
  }
  if (req.method !== "POST") {
    return sendJson(res, 405, { success: false, error: "Method not allowed" });
  }

  try {
    const body = await readJsonBody(req);
    const username = String(body.username || "").trim();
    const password = String(body.password || "");

    if (!username || !password) {
      return sendJson(res, 400, {
        success: false,
        error: "Please enter username and password.",
      });
    }

    let user = null;
    let authConfigured = false;

    const envUser = findEnvUser(username);
    if (envUser !== undefined) {
      authConfigured = true;
      user = envUser;
    }

    // Optional Supabase user table fallback when AUTH_SUPABASE_TABLE is configured
    const authTable = (process.env.AUTH_SUPABASE_TABLE || "").trim();
    if (!user && authTable) {
      const { url, key } = getSupabaseConfig();
      if (url && key) {
        authConfigured = true;
        const rows = await sbSelect(
          authTable,
          `username=eq.${encodeURIComponent(username)}&limit=1`
        );
        user = rows[0] || null;
      }
    }

    if (!authConfigured) {
      return sendJson(res, 500, {
        success: false,
        error:
          "Authentication is not configured. Set AUTH_USERS_JSON or APP_USERNAME/APP_PASSWORD in .env.",
      });
    }

    if (!user || !verifyPassword(password, user.password || user.password_hash || "")) {
      return sendJson(res, 401, {
        success: false,
        error: "Invalid username or password.",
      });
    }

    return sendJson(res, 200, {
      success: true,
      username: user.username || username,
      display_name: user.display_name || user.name || user.username || username,
      role: user.role || "member",
    });
  } catch (err) {
    return sendJson(res, 500, {
      success: false,
      error: err.message || "Login failed.",
    });
  }
};

