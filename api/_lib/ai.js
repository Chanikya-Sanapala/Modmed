const { loadEnv } = require("./env");

async function callGemini({ apiKey, model, system, message }) {
  const targetModel = model || process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    targetModel
  )}:generateContent`;

  const payload = {
    contents: [{ role: "user", parts: [{ text: message }] }],
    generationConfig: { temperature: 0.2 },
  };
  if (system) {
    payload.systemInstruction = { parts: [{ text: system }] };
  }

  const resp = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify(payload),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.error?.message || `Gemini HTTP ${resp.status}`);
  }
  const text = (data?.candidates?.[0]?.content?.parts || [])
    .map((p) => p.text || "")
    .join("")
    .trim();
  if (!text) throw new Error("Empty response from Gemini");
  return text;
}

async function callAnthropic({ apiKey, model, system, message }) {
  const targetModel = model || process.env.ANTHROPIC_MODEL || "claude-sonnet-4-20250514";
  const resp = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: targetModel,
      max_tokens: 4096,
      system: system || undefined,
      messages: [{ role: "user", content: message }],
    }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.error?.message || `Anthropic HTTP ${resp.status}`);
  }
  const text = (data?.content || [])
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
  if (!text) throw new Error("Empty response from Anthropic");
  return text;
}

async function callOpenAICompat({ baseUrl, apiKey, model, system, message }) {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const messages = [];
  if (system) messages.push({ role: "system", content: system });
  messages.push({ role: "user", content: message });

  const resp = await fetch(`${cleanBase}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.2,
    }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.error?.message || `OpenAI-compatible HTTP ${resp.status}`);
  }
  const text = (data?.choices?.[0]?.message?.content || "").trim();
  if (!text) throw new Error("Empty response from AI provider");
  return text;
}

async function callAI({ system = "", message = "", model = "" }) {
  loadEnv();

  const override = (process.env.AI_MODEL_OVERRIDE || "").trim();
  const requested = override || (model || "").trim();

  const geminiKey = process.env.GEMINI_API_KEY || "";
  const anthropicKey = process.env.ANTHROPIC_API_KEY || "";
  const openaiKey = process.env.OPENAI_API_KEY || "";
  const openaiBase = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";
  const compatKey = process.env.AI_COMPAT_API_KEY || process.env.MINIMAX_API_KEY || "";
  const compatBase = process.env.AI_COMPAT_BASE_URL || process.env.MINIMAX_BASE_URL || "";

  // Route by requested model family when matching credentials exist
  if (/^gemini/i.test(requested) && geminiKey) {
    return callGemini({ apiKey: geminiKey, model: requested, system, message });
  }
  if (/^minimax/i.test(requested) && compatKey && compatBase) {
    return callOpenAICompat({
      baseUrl: compatBase,
      apiKey: compatKey,
      model: requested,
      system,
      message,
    });
  }
  if (/^claude/i.test(requested) && anthropicKey) {
    return callAnthropic({ apiKey: anthropicKey, model: requested, system, message });
  }

  // Fallback to whichever provider is configured in .env
  if (geminiKey) {
    return callGemini({ apiKey: geminiKey, model: process.env.GEMINI_MODEL || "gemini-2.5-flash", system, message });
  }
  if (anthropicKey) {
    return callAnthropic({ apiKey: anthropicKey, model: process.env.ANTHROPIC_MODEL, system, message });
  }
  if (openaiKey) {
    return callOpenAICompat({
      baseUrl: openaiBase,
      apiKey: openaiKey,
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      system,
      message,
    });
  }
  if (compatKey && compatBase) {
    return callOpenAICompat({
      baseUrl: compatBase,
      apiKey: compatKey,
      model: requested || process.env.AI_COMPAT_MODEL || "minimax-m2.7",
      system,
      message,
    });
  }

  throw new Error(
    "No AI provider key configured. Set GEMINI_API_KEY, ANTHROPIC_API_KEY, OPENAI_API_KEY, or AI_COMPAT_API_KEY + AI_COMPAT_BASE_URL in .env"
  );
}

module.exports = { callAI };

