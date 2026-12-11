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
    const payload = await readJsonBody(req);
    const system =
      "You are an RCM operations performance coach. Review the employee's monthly scorecard JSON and provide prioritized, practical recommendations ordered by highest weighted score impact to improve their month-end rating. Use **bold** section headers and concise bullet points. Never mention any AI vendor or model name.";
    const message =
      "Analyze this employee's goal snapshot and give prioritized gap-closing actions:\n\n" +
      JSON.stringify(payload, null, 2);

    const text = await callAI({ system, message });
    return sendJson(res, 200, { recommendations: text, text });
  } catch (err) {
    return sendJson(res, 500, {
      error: err.message || "AI assist unavailable.",
    });
  }
};

