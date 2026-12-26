import type { AiStatus } from "./types.ts";

/**
 * Status konfigurasi Gemini untuk ringkasan dashboard.
 * Integrasi function/copy generation Gemini lengkap dikerjakan pada Modul 2.
 */
export function getAiStatus(): AiStatus {
  const key = process.env.GEMINI_API_KEY?.trim() ?? "";
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.1-flash-lite";
  return {
    configured: Boolean(key),
    model: key ? model : "fallback-deterministic",
    label: key ? `Gemini (${model})` : "Fallback Deterministik",
  };
}
