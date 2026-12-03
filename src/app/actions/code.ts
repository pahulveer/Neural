"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { workspaceFiles } from "@/db/schema";
import { createId } from "@/lib/utils";
import {
  mapWorkspaceAuthError,
  requireWorkspaceMember,
} from "@/lib/workspace-auth";

export const WORKSPACE_FILE_LANGUAGES = [
  "typescript",
  "javascript",
  "python",
  "html",
  "css",
  "json",
  "markdown",
] as const;

export type WorkspaceFileLanguage = (typeof WORKSPACE_FILE_LANGUAGES)[number];

export interface WorkspaceFileRecord {
  id: string;
  workspaceId: string;
  path: string;
  language: WorkspaceFileLanguage;
  content: string;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export type CodeActionResult<T = unknown> =
  | { ok: true; data?: T; updatedAt?: string }
  | { ok: false; error: string };

const ALLOWED_EDIT_ROLES = ["LEAD", "DEVELOPER", "RESEARCHER"] as const;

function nowIso(): string {
  return new Date().toISOString();
}

const safePathSchema = z
  .string()
  .trim()
  .min(1, "File path is required.")
  .max(120, "File path must be 120 characters or fewer.")
  .refine((val) => !val.startsWith("/"), "File path must be relative (no leading /).")
  .refine((val) => !val.endsWith("/"), "File path cannot end with /.")
  .refine((val) => !val.includes("\\"), "Use forward slashes (/) in file paths.")
  .refine((val) => !val.includes(".."), "File path cannot contain '..'.")
  .refine((val) => !val.includes("//"), "File path cannot contain empty segments ('//').")
  .refine(
    (val) => /^[a-zA-Z0-9._/-]+$/.test(val),
    "File path may only contain letters, numbers, '.', '_', '-', and '/'."
  )
  .refine(
    (val) =>
      val
        .split("/")
        .every((seg) => seg.length > 0 && seg !== "." && seg !== ".."),
    "Invalid path segment."
  );

const languageSchema = z.enum(WORKSPACE_FILE_LANGUAGES);

function inferLanguageFromPath(
  path: string,
  fallback: WorkspaceFileLanguage
): WorkspaceFileLanguage {
  const lower = path.toLowerCase();
  if (lower.endsWith(".ts") || lower.endsWith(".tsx")) return "typescript";
  if (lower.endsWith(".js") || lower.endsWith(".jsx")) return "javascript";
  if (lower.endsWith(".py")) return "python";
  if (lower.endsWith(".html") || lower.endsWith(".htm")) return "html";
  if (lower.endsWith(".css")) return "css";
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".md") || lower.endsWith(".mdx")) return "markdown";
  return fallback;
}

function isUniqueConstraintError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes("UNIQUE constraint failed") ||
    msg.includes("SQLITE_CONSTRAINT_UNIQUE") ||
    msg.includes("workspace_files_ws_path_idx")
  );
}

const createFileSchema = z.object({
  path: safePathSchema,
  language: languageSchema,
  content: z.string().max(200_000, "File content exceeds 200,000 characters.").optional(),
});

export async function createWorkspaceFile(
  workspaceId: string,
  input: {
    path: string;
    language: WorkspaceFileLanguage;
    content?: string;
  }
): Promise<CodeActionResult<WorkspaceFileRecord>> {
  const wsParsed = z.string().min(1).safeParse(workspaceId);
  const parsed = createFileSchema.safeParse(input);
  if (!wsParsed.success || !parsed.success) {
    return {
      ok: false,
      error: parsed.success
        ? "Invalid workspace ID."
        : (parsed.error.issues[0]?.message ?? "Invalid file input."),
    };
  }

  try {
    const { user } = await requireWorkspaceMember(workspaceId, [
      ...ALLOWED_EDIT_ROLES,
    ]);

    const id = createId("file");
    const ts = nowIso();
    const record: WorkspaceFileRecord = {
      id,
      workspaceId,
      path: parsed.data.path,
      language: parsed.data.language,
      content: parsed.data.content ?? "",
      updatedBy: user.id,
      createdAt: ts,
      updatedAt: ts,
    };

    await db.insert(workspaceFiles).values(record);

    revalidatePath(`/w/${workspaceId}`);
    revalidatePath(`/w/${workspaceId}/code`);
    return { ok: true, data: record, updatedAt: ts };
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return { ok: false, error: "A file with this path already exists." };
    }
    return {
      ok: false,
      error: mapWorkspaceAuthError(err, "Unable to create file."),
    };
  }
}

const updateFileSchema = z.object({
  fileId: z.string().min(1, "File ID is required."),
  content: z.string().max(200_000, "File content exceeds 200,000 characters."),
});

export async function updateWorkspaceFile(
  workspaceId: string,
  input: { fileId: string; content: string }
): Promise<CodeActionResult<{ id: string; updatedAt: string }>> {
  const wsParsed = z.string().min(1).safeParse(workspaceId);
  const parsed = updateFileSchema.safeParse(input);
  if (!wsParsed.success || !parsed.success) {
    return {
      ok: false,
      error: parsed.success
        ? "Invalid workspace ID."
        : (parsed.error.issues[0]?.message ?? "Invalid file update."),
    };
  }

  try {
    const { user } = await requireWorkspaceMember(workspaceId, [
      ...ALLOWED_EDIT_ROLES,
    ]);

    const ts = nowIso();
    const updated = await db
      .update(workspaceFiles)
      .set({
        content: parsed.data.content,
        updatedBy: user.id,
        updatedAt: ts,
      })
      .where(
        and(
          eq(workspaceFiles.id, parsed.data.fileId),
          eq(workspaceFiles.workspaceId, workspaceId)
        )
      )
      .returning({ id: workspaceFiles.id });

    if (updated.length === 0) {
      return { ok: false, error: "File not found." };
    }

    revalidatePath(`/w/${workspaceId}`);
    revalidatePath(`/w/${workspaceId}/code`);
    return { ok: true, data: { id: parsed.data.fileId, updatedAt: ts }, updatedAt: ts };
  } catch (err) {
    return {
      ok: false,
      error: mapWorkspaceAuthError(err, "Unable to save file."),
    };
  }
}

const renameFileSchema = z.object({
  fileId: z.string().min(1, "File ID is required."),
  newPath: safePathSchema,
});

export async function renameWorkspaceFile(
  workspaceId: string,
  input: { fileId: string; newPath: string }
): Promise<CodeActionResult<WorkspaceFileRecord>> {
  const wsParsed = z.string().min(1).safeParse(workspaceId);
  const parsed = renameFileSchema.safeParse(input);
  if (!wsParsed.success || !parsed.success) {
    return {
      ok: false,
      error: parsed.success
        ? "Invalid workspace ID."
        : (parsed.error.issues[0]?.message ?? "Invalid file rename."),
    };
  }

  try {
    const { user } = await requireWorkspaceMember(workspaceId, [
      ...ALLOWED_EDIT_ROLES,
    ]);

    const [existing] = await db
      .select()
      .from(workspaceFiles)
      .where(
        and(
          eq(workspaceFiles.id, parsed.data.fileId),
          eq(workspaceFiles.workspaceId, workspaceId)
        )
      )
      .limit(1);

    if (!existing) {
      return { ok: false, error: "File not found." };
    }

    const ts = nowIso();
    const nextLanguage = inferLanguageFromPath(
      parsed.data.newPath,
      existing.language
    );

    const [updated] = await db
      .update(workspaceFiles)
      .set({
        path: parsed.data.newPath,
        language: nextLanguage,
        updatedBy: user.id,
        updatedAt: ts,
      })
      .where(
        and(
          eq(workspaceFiles.id, parsed.data.fileId),
          eq(workspaceFiles.workspaceId, workspaceId)
        )
      )
      .returning();

    revalidatePath(`/w/${workspaceId}`);
    revalidatePath(`/w/${workspaceId}/code`);
    return { ok: true, data: updated, updatedAt: ts };
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return { ok: false, error: "A file with this path already exists." };
    }
    return {
      ok: false,
      error: mapWorkspaceAuthError(err, "Unable to rename file."),
    };
  }
}

const deleteFileSchema = z.object({
  fileId: z.string().min(1, "File ID is required."),
});

export async function deleteWorkspaceFile(
  workspaceId: string,
  input: { fileId: string }
): Promise<CodeActionResult<{ id: string }>> {
  const wsParsed = z.string().min(1).safeParse(workspaceId);
  const parsed = deleteFileSchema.safeParse(input);
  if (!wsParsed.success || !parsed.success) {
    return {
      ok: false,
      error: parsed.success
        ? "Invalid workspace ID."
        : (parsed.error.issues[0]?.message ?? "Invalid delete request."),
    };
  }

  try {
    await requireWorkspaceMember(workspaceId, [...ALLOWED_EDIT_ROLES]);

    const deleted = await db
      .delete(workspaceFiles)
      .where(
        and(
          eq(workspaceFiles.id, parsed.data.fileId),
          eq(workspaceFiles.workspaceId, workspaceId)
        )
      )
      .returning({ id: workspaceFiles.id });

    if (deleted.length === 0) {
      return { ok: false, error: "File not found." };
    }

    revalidatePath(`/w/${workspaceId}`);
    revalidatePath(`/w/${workspaceId}/code`);
    return { ok: true, data: { id: parsed.data.fileId } };
  } catch (err) {
    return {
      ok: false,
      error: mapWorkspaceAuthError(err, "Unable to delete file."),
    };
  }
}

const seedTemplateSchema = z.enum(["web-react", "python-lab"]);

const STARTER_TEMPLATES: Record<
  z.infer<typeof seedTemplateSchema>,
  Array<{ path: string; language: WorkspaceFileLanguage; content: string }>
> = {
  "web-react": [
    {
      path: "App.tsx",
      language: "typescript",
      content: `import React, { useState } from "react";
import "./styles.css";

export default function App() {
  const [samples, setSamples] = useState(128);
  const [lr, setLr] = useState(0.003);

  const loss = (1 / Math.sqrt(samples) + lr * 12).toFixed(4);

  return (
    <main className="lab-card">
      <header className="lab-header">
        <span className="lab-tag">NEURAL // SANDBOX</span>
        <h1>Sparse Probe Visualizer</h1>
      </header>
      <p className="lab-copy">
        Adjust batch size and learning rate to inspect estimated probe loss.
      </p>
      <div className="lab-metrics">
        <div className="metric-box">
          <span>Samples</span>
          <strong>{samples}</strong>
        </div>
        <div className="metric-box">
          <span>Est. Loss</span>
          <strong>{loss}</strong>
        </div>
      </div>
      <div className="lab-controls">
        <button onClick={() => setSamples((s) => s + 32)}>+32 Samples</button>
        <button onClick={() => setLr((v) => Number((v * 0.8).toFixed(4)))}>
          Decay LR
        </button>
      </div>
    </main>
  );
}
`,
    },
    {
      path: "styles.css",
      language: "css",
      content: `body {
  margin: 0;
  padding: 24px;
  font-family: system-ui, -apple-system, sans-serif;
  background: #f3efe7;
  color: #22211f;
}

.lab-card {
  max-width: 440px;
  margin: 0 auto;
  padding: 20px;
  background: #faf8f4;
  border: 1.5px solid #22211f;
  border-radius: 12px;
  box-shadow: 0 2px 0 #22211f;
}

.lab-tag {
  font-family: monospace;
  font-size: 11px;
  letter-spacing: 0.08em;
  color: #6e6a63;
}

.lab-header h1 {
  margin: 6px 0 8px;
  font-size: 20px;
}

.lab-copy {
  margin: 0 0 16px;
  font-size: 14px;
  color: #6e6a63;
}

.lab-metrics {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin-bottom: 16px;
}

.metric-box {
  padding: 10px 12px;
  background: #eae5dc;
  border: 1.5px solid #22211f;
  border-radius: 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.metric-box span {
  font-size: 11px;
  text-transform: uppercase;
  color: #6e6a63;
}

.lab-controls {
  display: flex;
  gap: 8px;
}

button {
  padding: 8px 12px;
  background: #faf8f4;
  color: #22211f;
  border: 1.5px solid #22211f;
  border-radius: 8px;
  font-weight: 600;
  cursor: pointer;
}

button:hover {
  background: #dfd9ce;
}
`,
    },
  ],
  "python-lab": [
    {
      path: "main.py",
      language: "python",
      content: `import math

def cosine_similarity(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return dot / (norm_a * norm_b)

if __name__ == "__main__":
    v1 = [0.82, 0.14, -0.45, 0.61]
    v2 = [0.79, 0.19, -0.41, 0.58]
    sim = cosine_similarity(v1, v2)
    print(f"Cosine similarity: {sim:.6f}")
`,
    },
    {
      path: "README.md",
      language: "markdown",
      content: `# Python Experiment Lab

Run \`main.py\` using the **Run Python** button in the right-hand console pane.

- Runtime: Pyodide WebAssembly (loaded on demand)
- Edit \`main.py\` and press \`Ctrl+S\` / \`Cmd+S\` to save immediately.
`,
    },
  ],
};

export async function seedStarterTemplate(
  workspaceId: string,
  template: "web-react" | "python-lab"
): Promise<CodeActionResult<WorkspaceFileRecord[]>> {
  const wsParsed = z.string().min(1).safeParse(workspaceId);
  const tplParsed = seedTemplateSchema.safeParse(template);
  if (!wsParsed.success || !tplParsed.success) {
    return { ok: false, error: "Invalid starter template request." };
  }

  try {
    const { user } = await requireWorkspaceMember(workspaceId, [
      ...ALLOWED_EDIT_ROLES,
    ]);

    const existing = await db
      .select({ id: workspaceFiles.id })
      .from(workspaceFiles)
      .where(eq(workspaceFiles.workspaceId, workspaceId))
      .limit(1);

    if (existing.length > 0) {
      return {
        ok: false,
        error: "Starter templates can only be seeded in an empty workspace.",
      };
    }

    const ts = nowIso();
    const specs = STARTER_TEMPLATES[tplParsed.data];
    const records: WorkspaceFileRecord[] = specs.map((spec) => ({
      id: createId("file"),
      workspaceId,
      path: spec.path,
      language: spec.language,
      content: spec.content,
      updatedBy: user.id,
      createdAt: ts,
      updatedAt: ts,
    }));

    await db.insert(workspaceFiles).values(records);

    revalidatePath(`/w/${workspaceId}`);
    revalidatePath(`/w/${workspaceId}/code`);
    return { ok: true, data: records, updatedAt: ts };
  } catch (err) {
    return {
      ok: false,
      error: mapWorkspaceAuthError(err, "Unable to seed starter template."),
    };
  }
}
