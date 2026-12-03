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
