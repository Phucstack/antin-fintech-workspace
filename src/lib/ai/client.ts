import { GoogleGenAI } from "@google/genai";
import fs from "fs/promises";
import path from "path";

export interface AllowedSampleSpec {
  publicPath: string;
  relativeDiskPath: string;
  mimeType: string;
  hint: "fake-bill" | "phishing-sms";
  labelVi: string;
}

export const ALLOWED_SAMPLE_IMAGES: Record<string, AllowedSampleSpec> = {
  "/samples/sample-fake-bill.jpg": {
    publicPath: "/samples/sample-fake-bill.jpg",
    relativeDiskPath: path.join("public", "samples", "sample-fake-bill.jpg"),
    mimeType: "image/jpeg",
    hint: "fake-bill",
    labelVi: "Ảnh mẫu biên lai chuyển khoản nghi vấn chỉnh sửa",
  },
  "/samples/sample-phishing-sms.jpg": {
    publicPath: "/samples/sample-phishing-sms.jpg",
    relativeDiskPath: path.join("public", "samples", "sample-phishing-sms.jpg"),
    mimeType: "image/jpeg",
    hint: "phishing-sms",
    labelVi: "Ảnh mẫu tin nhắn SMS giả mạo ngân hàng",
  },
};

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key.length < 10) {
    return false;
  }
  if (key === "your_gemini_api_key_here" || key.startsWith("replace-with")) {
    return false;
  }
  return true;
}

export function getGeminiModelName(): string {
  return process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
}

let cachedWorkingModel: string | null = null;
let discoveredModelsCache: string[] | null = null;

export function getActiveGeminiModel(): string {
  return cachedWorkingModel || getGeminiModelName();
}

export function markWorkingGeminiModel(model: string): void {
  cachedWorkingModel = model;
  clearGeminiError();
}

export function getCandidateGeminiModels(): string[] {
  const ordered = [
    cachedWorkingModel,
    process.env.GEMINI_MODEL?.trim() || null,
    "gemini-3.8-flash",
    "gemini-3.5-flash",
    "gemini-3.0-flash",
    "gemini-2.5-flash",
    "gemini-flash-latest",
    ...(discoveredModelsCache ?? []),
  ];
  return Array.from(new Set(ordered.filter((m): m is string => Boolean(m))));
}

export async function discoverAvailableFlashModels(
  gemini: GoogleGenAI
): Promise<string[]> {
  if (discoveredModelsCache) {
    return discoveredModelsCache;
  }
  try {
    const pager = await withTimeout(gemini.models.list(), 10_000);
    const found: string[] = [];
    for await (const m of pager) {
      const rawName = (m.name || "").replace(/^models\//, "");
      if (!rawName.startsWith("gemini-")) continue;
      if (/embedding|imagen|veo|tts|audio|robotics|aqa/i.test(rawName)) continue;
      if (/flash/i.test(rawName)) {
        found.push(rawName);
      }
    }
    // Prefer higher version numbers first (e.g. 3.8 > 3.5 > 3.0 > 2.5)
    found.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    discoveredModelsCache = found.slice(0, 6);
    return discoveredModelsCache;
  } catch {
    return [];
  }
}

let lastGeminiErrorSafe: string | null = null;

export function recordGeminiError(err: unknown): void {
  const raw = err instanceof Error ? err.message : String(err);
  const redacted = raw
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, "[REDACTED]")
    .replace(/key=[^&\s]+/gi, "key=[REDACTED]")
    .replace(/\s+/g, " ")
    .trim();
  lastGeminiErrorSafe = redacted.slice(0, 220);
  console.warn("[ai] Gemini call failed:", lastGeminiErrorSafe);
}

export function clearGeminiError(): void {
  lastGeminiErrorSafe = null;
}

export function getLastGeminiError(): string | null {
  return lastGeminiErrorSafe;
}

const DEFAULT_GEMINI_BASE_URL = "https://generativelanguage.googleapis.com";

export function isLocalhostUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase();
    return (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "0.0.0.0"
    );
  } catch {
    return false;
  }
}

function isCloudEnvironment(): boolean {
  return (
    process.env.VERCEL === "1" ||
    process.env.RENDER === "true" ||
    process.env.NETLIFY === "true"
  );
}

export function resolveGeminiHttpOptions(): { baseUrl?: string } | undefined {
  const configuredBaseUrl = process.env.GOOGLE_GEMINI_BASE_URL?.trim();
  if (
    isCloudEnvironment() &&
    configuredBaseUrl &&
    isLocalhostUrl(configuredBaseUrl)
  ) {
    return { baseUrl: DEFAULT_GEMINI_BASE_URL };
  }
  return undefined;
}

let cachedClient: GoogleGenAI | null = null;
let cachedClientKey: string | null = null;

export function getGeminiClient(): GoogleGenAI | null {
  if (!isGeminiConfigured()) {
    return null;
  }
  const apiKey = process.env.GEMINI_API_KEY!.trim();
  const httpOptions = resolveGeminiHttpOptions();
  const cacheSignature = `${apiKey}|${httpOptions?.baseUrl ?? ""}`;
  if (!cachedClient || cachedClientKey !== cacheSignature) {
    cachedClient = new GoogleGenAI({
      apiKey,
      ...(httpOptions ? { httpOptions } : {}),
    });
    cachedClientKey = cacheSignature;
  }
  return cachedClient;
}

/**
 * Enforce copy rule: never output em-dashes or en-dashes in Vietnamese UI strings.
 */
export function sanitizeVietnameseCopy(input: string): string {
  return input
    .replace(/\s*[\u2014\u2013]\s*/g, " - ")
    .replace(/[\u2014\u2013]/g, "-")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`Gemini request timed out after ${timeoutMs}ms`)),
          timeoutMs
        );
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export function stripDataUrlPrefix(base64Input: string): {
  data: string;
  detectedMimeType?: string;
} {
  const trimmed = base64Input.trim();
  const match = trimmed.match(/^data:([^;]+);base64,(.+)$/i);
  if (match) {
    return {
      detectedMimeType: match[1],
      data: match[2].replace(/\s+/g, ""),
    };
  }
  return {
    data: trimmed.replace(/\s+/g, ""),
  };
}

export async function loadAllowedSampleImage(samplePath: string): Promise<
  | {
      ok: true;
      base64Data: string;
      mimeType: string;
      hint: "fake-bill" | "phishing-sms";
      labelVi: string;
    }
  | { ok: false; error: string }
> {
  const normalized = samplePath.trim();
  const spec = ALLOWED_SAMPLE_IMAGES[normalized];
  if (!spec) {
    return {
      ok: false,
      error:
        "Đường dẫn ảnh mẫu không nằm trong danh sách cho phép (từ chối để chống Path Traversal).",
    };
  }

  const fullPath = path.resolve(process.cwd(), spec.relativeDiskPath);
  const publicRoot = path.resolve(process.cwd(), "public", "samples");
  if (!fullPath.startsWith(publicRoot)) {
    return {
      ok: false,
      error: "Đường dẫn tệp mẫu không hợp lệ.",
    };
  }

  try {
    const buffer = await fs.readFile(fullPath);
    return {
      ok: true,
      base64Data: buffer.toString("base64"),
      mimeType: spec.mimeType,
      hint: spec.hint,
      labelVi: spec.labelVi,
    };
  } catch {
    return {
      ok: false,
      error: "Không thể đọc tệp ảnh mẫu trên máy chủ.",
    };
  }
}
