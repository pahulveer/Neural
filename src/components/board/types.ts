export type TaskStatus = "backlog" | "in_progress" | "review" | "done";
export type TaskPriority = "low" | "medium" | "high";
export type MemberRole = "LEAD" | "DEVELOPER" | "RESEARCHER" | "REVIEWER";

export interface BoardTask {
  id: string;
  code: string;
  title: string;
  description: string;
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
  { id: "backlog", label: "01 // BACKLOG" },
  { id: "in_progress", label: "02 // IN PROGRESS" },
  { id: "review", label: "03 // IN REVIEW" },
  { id: "done", label: "04 // DONE" },
];
