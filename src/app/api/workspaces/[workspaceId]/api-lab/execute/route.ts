import { NextRequest, NextResponse } from "next/server";
import dns from "node:dns/promises";
import net from "node:net";
import { z } from "zod";
import { requireWorkspaceMember } from "@/lib/workspace-auth";

export const preferredRegion = "bom1";

const MAX_RESPONSE_BYTES = 512 * 1024; // 512 KB
const REQUEST_TIMEOUT_MS = 10_000;

const HOP_BY_HOP_HEADERS = new Set([
  "host",
  "connection",
  "content-length",
  "cookie",
  "transfer-encoding",
  "keep-alive",
  "upgrade",
]);

const executeSchema = z.object({
  method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]),
  url: z.string().trim().min(1).max(2000),
  headers: z
    .array(
      z.object({
        key: z.string().max(200),
        value: z.string().max(4000),
        enabled: z.boolean(),
      })
    )
    .max(100)
    .optional()
    .default([]),
  body: z.string().max(100000).optional().default(""),
});

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split(".").map((n) => Number.parseInt(n, 10));
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) {
    return true;
  }
  const [a, b] = parts;

  // 0.0.0.0/8 (this network)
  if (a === 0) return true;
  // 10.0.0.0/8 (RFC1918)
  if (a === 10) return true;
  // 127.0.0.0/8 (loopback)
  if (a === 127) return true;
  // 169.254.0.0/16 (link-local & cloud metadata)
  if (a === 169 && b === 254) return true;
  // 172.16.0.0/12 (RFC1918)
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.168.0.0/16 (RFC1918)
  if (a === 192 && b === 168) return true;
  // 100.64.0.0/10 (CGNAT)
  if (a === 100 && b >= 64 && b <= 127) return true;

  return false;
}

function isBlockedIp(address: string): boolean {
  const clean = address.trim().toLowerCase();
  if (!clean) return true;

  // Strip IPv6 zone index if present (e.g. fe80::1%eth0)
  const noZone = clean.split("%")[0];

  if (net.isIPv4(noZone)) {
    return isBlockedIpv4(noZone);
  }

  if (net.isIPv6(noZone)) {
    // :: or ::1
    if (noZone === "::" || noZone === "::1") return true;

    // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1)
    if (noZone.startsWith("::ffff:")) {
      const mapped = noZone.slice(7);
      if (net.isIPv4(mapped)) {
        return isBlockedIpv4(mapped);
      }
      // Hex form ::ffff:7f00:1 etc. -> block to be safe
      return true;
    }

    // fc00::/7 (unique local IPv6: fc.. or fd..)
    if (noZone.startsWith("fc") || noZone.startsWith("fd")) return true;

    // fe80::/10 (link-local IPv6: fe80..febf)
    const firstHextet = Number.parseInt(noZone.split(":")[0] || "0", 16);
    if (!Number.isNaN(firstHextet) && firstHextet >= 0xfe80 && firstHextet <= 0xfebf) {
      return true;
    }

    return false;
  }

  return true;
}

async function assertSafeTargetUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("SSRF_INVALID_URL");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("SSRF_INVALID_PROTOCOL");
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (
    !hostname ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local")
  ) {
    throw new Error("SSRF_BLOCKED_HOST");
  }

  if (net.isIP(hostname) !== 0) {
    if (isBlockedIp(hostname)) {
      throw new Error("SSRF_BLOCKED_IP");
    }
    return parsed;
  }

  let records: Array<{ address: string; family: number }>;
  try {
    records = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new Error("SSRF_DNS_FAILED");
  }

  if (!records || records.length === 0) {
    throw new Error("SSRF_DNS_FAILED");
  }

  for (const record of records) {
    if (isBlockedIp(record.address)) {
      throw new Error("SSRF_BLOCKED_IP");
    }
  }

  return parsed;
}

async function readBodyWithLimit(
  response: Response,
  maxBytes: number
): Promise<{ text: string; sizeBytes: number; truncated: boolean }> {
  if (!response.body) {
    return { text: "", sizeBytes: 0, truncated: false };
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  let truncated = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      if (totalBytes + value.byteLength > maxBytes) {
        const remaining = maxBytes - totalBytes;
        if (remaining > 0) {
          chunks.push(value.subarray(0, remaining));
          totalBytes += remaining;
        }
        truncated = true;
        await reader.cancel().catch(() => {});
        break;
      }

      chunks.push(value);
      totalBytes += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  const decoder = new TextDecoder("utf-8", { fatal: false });
  return {
    text: decoder.decode(merged),
    sizeBytes: totalBytes,
    truncated,
  };
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;

  try {
    await requireWorkspaceMember(workspaceId);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unauthorized";
    const status = msg === "UNAUTHENTICATED" ? 401 : 403;
    return NextResponse.json({ error: msg }, { status });
  }

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsedInput = executeSchema.safeParse(payload);
  if (!parsedInput.success) {
    return NextResponse.json(
      { error: parsedInput.error.issues[0]?.message ?? "Invalid request." },
      { status: 400 }
    );
  }

  const { method, url, headers, body } = parsedInput.data;

  let targetUrl: URL;
  try {
    targetUrl = await assertSafeTargetUrl(url);
  } catch (err) {
    const code = err instanceof Error ? err.message : "SSRF_BLOCKED";
    const messageMap: Record<string, string> = {
      SSRF_INVALID_URL: "Invalid target URL.",
      SSRF_INVALID_PROTOCOL: "Only http:// and https:// URLs are allowed.",
      SSRF_BLOCKED_HOST: "Requests to localhost or local hostnames are blocked.",
      SSRF_BLOCKED_IP:
        "Requests to private, loopback, link-local, or metadata IP ranges are blocked.",
      SSRF_DNS_FAILED: "Unable to resolve target hostname.",
    };
    return NextResponse.json(
      { error: messageMap[code] ?? "Target URL is not allowed." },
      { status: 400 }
    );
  }

  const forwardHeaders = new Headers();
  for (const row of headers) {
    if (!row.enabled) continue;
    const key = row.key.trim();
    if (!key) continue;
    if (HOP_BY_HOP_HEADERS.has(key.toLowerCase())) continue;
    forwardHeaders.set(key, row.value);
  }

  const canHaveBody = method !== "GET";
  const startMs = performance.now();

  try {
    const res = await fetch(targetUrl.toString(), {
      method,
      headers: forwardHeaders,
      body: canHaveBody && body.length > 0 ? body : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const { text, sizeBytes, truncated } = await readBodyWithLimit(
      res,
      MAX_RESPONSE_BYTES
    );
    const durationMs = Math.round(performance.now() - startMs);

    const responseHeaders: Record<string, string> = {};
    res.headers.forEach((value, key) => {
      responseHeaders[key] = value;
    });

    const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
    let isJson = contentType.includes("application/json") || contentType.includes("+json");
    if (!isJson && !truncated && text.trim().length > 0) {
      const trimmed = text.trim();
      if (
        (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
        (trimmed.startsWith("[") && trimmed.endsWith("]"))
      ) {
        try {
          JSON.parse(trimmed);
          isJson = true;
        } catch {
          isJson = false;
        }
      }
    }

    return NextResponse.json({
      ok: res.ok,
      status: res.status,
      statusText: res.statusText,
      durationMs,
      sizeBytes,
      headers: responseHeaders,
      body: text,
      isJson,
      truncated,
    });
  } catch (err) {
    const durationMs = Math.round(performance.now() - startMs);
    const message =
      err instanceof Error
        ? err.name === "TimeoutError" || err.message.includes("aborted")
          ? "Request timed out after 10,000ms."
          : err.message.includes("redirect")
            ? "Redirects are disabled for SSRF protection."
            : err.message
        : "Upstream request failed.";

    return NextResponse.json(
      {
        error: message,
        durationMs,
      },
      { status: 502 }
    );
  }
}
