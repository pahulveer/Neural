import { NextRequest, NextResponse } from "next/server";
import dns from "node:dns/promises";
import net from "node:net";
import { Agent, fetch as undiciFetch, type Response as UndiciResponse } from "undici";
import { z } from "zod";
import { checkRateLimit } from "@/lib/rate-limit";
import { requireWorkspaceMember } from "@/lib/workspace-auth";

export const preferredRegion = "bom1";

const MAX_RESPONSE_BYTES = 512 * 1024; // 512 KB
const REQUEST_TIMEOUT_MS = 10_000;
const USER_RATE_LIMIT = 20;
const WORKSPACE_RATE_LIMIT = 60;
const RATE_WINDOW_MS = 60_000;

const HEADER_NAME_REGEX = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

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
        key: z
          .string()
          .max(200)
          .refine((v) => !/[\r\n\0]/.test(v), "Invalid header character")
          .refine(
            (v) => v.trim().length === 0 || HEADER_NAME_REGEX.test(v.trim()),
            "Invalid header name"
          ),
        value: z
          .string()
          .max(4000)
          .refine((v) => !/[\r\n\0]/.test(v), "Invalid header character"),
        enabled: z.boolean(),
      })
    )
    .max(100)
    .optional()
    .default([]),
  body: z.string().max(100000).optional().default(""),
});

interface PinnedAddress {
  address: string;
  family: 4 | 6;
}

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split(".").map((n) => Number.parseInt(n, 10));
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) {
    return true;
  }
  const [a, b] = parts;

  if (a === 0) return true;
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;

  return false;
}

function isBlockedIp(address: string): boolean {
  const clean = address.trim().toLowerCase();
  if (!clean) return true;

  const noZone = clean.split("%")[0];

  if (net.isIPv4(noZone)) {
    return isBlockedIpv4(noZone);
  }

  if (net.isIPv6(noZone)) {
    if (noZone === "::" || noZone === "::1") return true;

    if (noZone.startsWith("::ffff:")) {
      const mapped = noZone.slice(7);
      if (net.isIPv4(mapped)) {
        return isBlockedIpv4(mapped);
      }
      return true;
    }

    if (noZone.startsWith("fc") || noZone.startsWith("fd")) return true;

    const firstHextet = Number.parseInt(noZone.split(":")[0] || "0", 16);
    if (!Number.isNaN(firstHextet) && firstHextet >= 0xfe80 && firstHextet <= 0xfebf) {
      return true;
    }

    return false;
  }

  return true;
}

async function assertSafeTargetUrl(rawUrl: string): Promise<{
  url: URL;
  hostname: string;
  addresses: PinnedAddress[];
}> {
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

  const ipVersion = net.isIP(hostname);
  if (ipVersion !== 0) {
    if (isBlockedIp(hostname)) {
      throw new Error("SSRF_BLOCKED_IP");
    }
    return {
      url: parsed,
      hostname,
      addresses: [{ address: hostname, family: ipVersion === 6 ? 6 : 4 }],
    };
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

  const addresses: PinnedAddress[] = [];
  for (const record of records) {
    if (isBlockedIp(record.address)) {
      throw new Error("SSRF_BLOCKED_IP");
    }
    addresses.push({
      address: record.address,
      family: record.family === 6 ? 6 : 4,
    });
  }

  return { url: parsed, hostname, addresses };
}

async function readBodyWithLimit(
  response: UndiciResponse,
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

  let userId: string;
  try {
    const { user } = await requireWorkspaceMember(workspaceId, [
      "LEAD",
      "DEVELOPER",
      "RESEARCHER",
    ]);
    userId = user.id;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unauthorized";
    const status = msg === "UNAUTHENTICATED" ? 401 : 403;
    return NextResponse.json({ error: msg }, { status });
  }

  const userLimit = checkRateLimit(
    `api-lab:user:${userId}`,
    USER_RATE_LIMIT,
    RATE_WINDOW_MS
  );
  if (!userLimit.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please wait before sending more requests." },
      {
        status: 429,
        headers: { "Retry-After": String(userLimit.retryAfterSeconds) },
      }
    );
  }

  const wsLimit = checkRateLimit(
    `api-lab:ws:${workspaceId}`,
    WORKSPACE_RATE_LIMIT,
    RATE_WINDOW_MS
  );
  if (!wsLimit.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please wait before sending more requests." },
      {
        status: 429,
        headers: { "Retry-After": String(wsLimit.retryAfterSeconds) },
      }
    );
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
  let targetHostname: string;
  let pinnedAddresses: PinnedAddress[];
  try {
    const resolved = await assertSafeTargetUrl(url);
    targetUrl = resolved.url;
    targetHostname = resolved.hostname;
    pinnedAddresses = resolved.addresses;
  } catch (err) {
    const code = err instanceof Error ? err.message : "SSRF_BLOCKED";
    if (code === "SSRF_DNS_FAILED") {
      return NextResponse.json(
        { error: "Could not resolve target host." },
        { status: 502 }
      );
    }
    const messageMap: Record<string, string> = {
      SSRF_INVALID_URL: "Invalid target URL.",
      SSRF_INVALID_PROTOCOL: "Only http:// and https:// URLs are allowed.",
      SSRF_BLOCKED_HOST: "Requests to localhost or local hostnames are blocked.",
      SSRF_BLOCKED_IP:
        "Requests to private, loopback, link-local, or metadata IP ranges are blocked.",
    };
    return NextResponse.json(
      { error: messageMap[code] ?? "Target URL is not allowed." },
      { status: 400 }
    );
  }

  const forwardHeaders = new Headers();
  try {
    for (const row of headers) {
      if (!row.enabled) continue;
      const key = row.key.trim();
      if (!key) continue;
      if (HOP_BY_HOP_HEADERS.has(key.toLowerCase())) continue;
      forwardHeaders.set(key, row.value);
    }
  } catch {
    return NextResponse.json(
      { error: "Invalid request header." },
      { status: 400 }
    );
  }

  const canHaveBody = method !== "GET";
  const startMs = performance.now();

  const agent = new Agent({
    connect: {
      lookup: (lookupHostname, options, callback) => {
        const cleanLookupHost = lookupHostname
          .replace(/^\[|\]$/g, "")
          .toLowerCase();
        if (cleanLookupHost !== targetHostname) {
          callback(
            new Error("SSRF_HOSTNAME_MISMATCH") as NodeJS.ErrnoException,
            ""
          );
          return;
        }
        if (options?.all) {
          callback(null, pinnedAddresses);
          return;
        }
        const first = pinnedAddresses[0];
        callback(null, first.address, first.family);
      },
    },
  });

  try {
    const res = await undiciFetch(targetUrl.toString(), {
      method,
      headers: forwardHeaders,
      body: canHaveBody && body.length > 0 ? body : undefined,
      redirect: "error",
      dispatcher: agent,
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
    let isJson =
      contentType.includes("application/json") || contentType.includes("+json");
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

    console.info(
      JSON.stringify({
        event: "api_lab_execute",
        workspaceId,
        userId,
        method,
        hostname: targetHostname,
        status: res.status,
        durationMs,
      })
    );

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
    console.error("[api-lab/execute] Upstream error:", err);

    const errName = err instanceof Error ? err.name : "";
    const errMessage = err instanceof Error ? err.message.toLowerCase() : "";
    const causeCode =
      err instanceof Error &&
      typeof err.cause === "object" &&
      err.cause !== null &&
      "code" in err.cause
        ? String((err.cause as { code?: unknown }).code ?? "")
        : "";

    let httpStatus = 502;
    let safeError = "Upstream request failed.";

    if (
      errName === "TimeoutError" ||
      errName === "AbortError" ||
      errMessage.includes("aborted")
    ) {
      httpStatus = 504;
      safeError = "Request timed out after 10,000ms.";
    } else if (errMessage.includes("redirect")) {
      httpStatus = 400;
      safeError = "Redirects are disabled for SSRF protection.";
    } else if (errMessage.includes("ssrf_hostname_mismatch")) {
      httpStatus = 400;
      safeError = "Target hostname mismatch blocked.";
    } else if (causeCode === "ENOTFOUND" || causeCode === "EAI_AGAIN") {
      httpStatus = 502;
      safeError = "Could not resolve target host.";
    }

    console.info(
      JSON.stringify({
        event: "api_lab_execute",
        workspaceId,
        userId,
        method,
        hostname: targetHostname,
        status: httpStatus,
        durationMs,
      })
    );

    return NextResponse.json(
      {
        error: safeError,
        durationMs,
      },
      { status: httpStatus }
    );
  } finally {
    await agent.close().catch(() => {});
  }
}
