const { loadEnv } = require("./env");

function getSupabaseConfig() {
  loadEnv();
  const url = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || "";
  return { url, key };
}

async function sbSelect(table, queryString = "") {
  const { url, key } = getSupabaseConfig();
  if (!url || !key) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_KEY/SUPABASE_SERVICE_ROLE_KEY in .env");
  }
  const target = `${url}/rest/v1/${table}${queryString ? `?${queryString}` : ""}`;
  const headers = {
    apikey: key,
    Accept: "application/json",
  };
  if (key.startsWith("eyJ")) {
    headers.Authorization = `Bearer ${key}`;
  }
  const resp = await fetch(target, { headers });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Supabase ${table} error (${resp.status}): ${errText.slice(0, 200)}`);
  }
  return resp.json();
}

module.exports = { getSupabaseConfig, sbSelect };

