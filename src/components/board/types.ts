export type TaskStatus = "backlog" | "in_progress" | "review" | "done";
export type TaskPriority = "low" | "medium" | "high";
export type TaskType = "task" | "bug" | "spec" | "feature";
export type MemberRole = "LEAD" | "DEVELOPER" | "RESEARCHER" | "REVIEWER";

export interface BoardTask {
  id: string;
  code: string;
  title: string;
  description: string;
  type: TaskType;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeUserId: string | null;
  assigneeName: string;
  assigneeInitials: string;
  order: number;
  commentCount: number;
}

export interface BoardComment {
  id: string;
  taskId: string | null;
  authorUserId: string | null;
  authorName: string;
  authorRole: MemberRole;
  body: string;
  createdAt: string;
}

export interface BoardMember {
  userId: string;
  name: string;
  username: string;
  role: MemberRole;
}

export const BOARD_COLUMNS: {
  id: TaskStatus;
  label: string;
}[] = [
  { id: "backlog", label: "Backlog" },
  { id: "in_progress", label: "In Progress" },
  { id: "review", label: "In Review" },
  { id: "done", label: "Done" },
];
