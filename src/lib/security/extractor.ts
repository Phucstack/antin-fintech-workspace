import type { ExtractedEntities } from "@/lib/types";

export function normalizeVietnamese(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function extractHostname(urlOrDomain: string): string | null {
  const trimmed = urlOrDomain.trim().replace(/[),.;:!?]+$/, "");
  if (!trimmed) return null;
  try {
    const withProto = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const parsed = new URL(withProto);
    return parsed.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

export function extractEntitiesFromInput(params: {
  text?: string;
  url?: string;
  accountNumber?: string;
}): ExtractedEntities {
  const combined = [params.text ?? "", params.url ?? "", params.accountNumber ?? ""]
    .filter(Boolean)
    .join(" \n ");

  const urlSet = new Set<string>();
  const accountSet = new Set<string>();
  const phoneSet = new Set<string>();
  const amountSet = new Set<string>();

  // 1. Explicit URL field
  if (params.url && params.url.trim()) {
    urlSet.add(params.url.trim());
  }

  // 2. Full URLs and bare suspicious domain tokens in text
  const urlRegex =
    /\b(?:https?:\/\/[^\s"'<>]+|(?:[a-z0-9-]+\.)+(?:xyz|top|click|tk|vip|icu|shop|online|site|vn|com|net|org)(?:\/[^\s"'<>]*)?)/gi;
  for (const match of combined.matchAll(urlRegex)) {
    const candidate = match[0].replace(/[),.;:!?]+$/, "");
    // Avoid catching email addresses like user@domain.vn
    const startIdx = match.index ?? 0;
    if (startIdx > 0 && combined[startIdx - 1] === "@") {
      continue;
    }
    if (candidate.includes(".")) {
      urlSet.add(candidate);
    }
  }

  // 3. Vietnamese phone numbers (03x, 05x, 07x, 08x, 09x or +84...)
  const phoneRegex = /(?:\+84|0)(?:3|5|7|8|9)[0-9.\-\s]{7,10}\b/g;
  for (const match of combined.matchAll(phoneRegex)) {
    const digits = match[0].replace(/\D/g, "");
    if (digits.length === 10 || (digits.startsWith("84") && digits.length === 11)) {
      phoneSet.add(digits);
    }
  }

  // 4. Explicit account number
  if (params.accountNumber) {
    const cleanExplicit = params.accountNumber.replace(/\D/g, "");
    if (cleanExplicit.length >= 8 && cleanExplicit.length <= 16) {
      accountSet.add(cleanExplicit);
    }
  }

  // 5. Bank account numbers (8-16 consecutive digits, excluding matched VN phones)
  const digitRegex = /\b\d{8,16}\b/g;
  for (const match of combined.matchAll(digitRegex)) {
    const candidate = match[0];
    if (phoneSet.has(candidate)) {
      continue;
    }
    accountSet.add(candidate);
  }

  // 6. VND amounts
  const amountRegex =
    /\b\d{1,3}(?:[.,]\d{3})+(?:\s*(?:vnd|vnđ|đ|d))?\b|\b\d+(?:[.,]\d+)?\s*(?:triệu|trieu|tr|nghìn|nghin|k|vnd|vnđ|đ)\b/gi;
  for (const match of combined.matchAll(amountRegex)) {
    const cleaned = match[0].trim();
    if (cleaned.length >= 2) {
      amountSet.add(cleaned);
    }
  }

  return {
    urls: Array.from(urlSet),
    accounts: Array.from(accountSet),
    phones: Array.from(phoneSet),
    amounts: Array.from(amountSet),
  };
}
