import { relations, sql } from "drizzle-orm";
import {
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

// ============================================================================
// Better Auth Tables (SQLite + Username Plugin)
// ============================================================================

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" })
    .notNull()
    .default(false),
  image: text("image"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`),
  username: text("username").unique(),
  displayUsername: text("display_username"),
});

export const session = sqliteTable("session", {
  id: text("id").primaryKey(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

export const account = sqliteTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: integer("access_token_expires_at", {
    mode: "timestamp_ms",
  }),
  refreshTokenExpiresAt: integer("refresh_token_expires_at", {
    mode: "timestamp_ms",
  }),
  scope: text("scope"),
  password: text("password"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`),
});

export const verification = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).default(
    sql`(cast(unixepoch('subsecond') * 1000 as integer))`
  ),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).default(
    sql`(cast(unixepoch('subsecond') * 1000 as integer))`
  ),
});

// ============================================================================
// NEURAL Research Workspace & Collaboration Tables
// ============================================================================

export const workspaces = sqliteTable("workspaces", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  code: text("code").notNull(),
  description: text("description").notNull(),
  createdByUserId: text("created_by_user_id").references(() => user.id, {
    onDelete: "set null",
  }),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(CURRENT_TIMESTAMP)`),
});

export const workspaceMembers = sqliteTable(
  "workspace_members",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role", {
      enum: ["LEAD", "DEVELOPER", "RESEARCHER", "REVIEWER"],
    })
      .notNull()
      .default("RESEARCHER"),
    lastSeenAt: text("last_seen_at")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
    joinedAt: text("joined_at")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
  },
  (table) => [
    uniqueIndex("workspace_members_ws_user_idx").on(
      table.workspaceId,
      table.userId
    ),
  ]
);

export const workspaceInvites = sqliteTable("workspace_invites", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  invitedByUserId: text("invited_by_user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  invitedUserId: text("invited_user_id").references(() => user.id, {
    onDelete: "cascade",
  }),
  token: text("token").notNull().unique(),
  defaultRole: text("default_role", {
    enum: ["DEVELOPER", "RESEARCHER", "REVIEWER"],
  })
    .notNull()
    .default("RESEARCHER"),
  allowRoleSelection: integer("allow_role_selection", { mode: "boolean" })
    .notNull()
    .default(true),
  status: text("status", {
    enum: ["pending", "accepted", "revoked"],
  })
    .notNull()
    .default("pending"),
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(CURRENT_TIMESTAMP)`),
});

export const milestones = sqliteTable("milestones", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  completed: integer("completed", { mode: "boolean" }).notNull().default(false),
  order: integer("order").notNull().default(0),
  updatedAt: text("updated_at")
    .notNull()
    .default("2026-12-01 00:00:00")
    .$defaultFn(() => new Date().toISOString().slice(0, 19).replace("T", " ")),
});

export const tasks = sqliteTable("tasks", {
  id: text("id").primaryKey(),
  code: text("code").notNull(),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  type: text("type", {
    enum: ["task", "bug", "spec", "feature"],
  })
    .notNull()
    .default("task"),
  status: text("status", {
    enum: ["backlog", "in_progress", "review", "done"],
  })
    .notNull()
    .default("backlog"),
  priority: text("priority", {
    enum: ["low", "medium", "high"],
  })
    .notNull()
    .default("medium"),
  assigneeUserId: text("assignee_user_id").references(() => user.id, {
    onDelete: "set null",
  }),
  assigneeName: text("assignee_name").notNull(),
  assigneeInitials: text("assignee_initials").notNull(),
  order: integer("order").notNull().default(0),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(CURRENT_TIMESTAMP)`),
  updatedAt: text("updated_at")
    .notNull()
    .default("2026-12-01 00:00:00")
    .$defaultFn(() => new Date().toISOString().slice(0, 19).replace("T", " ")),
});

export const references = sqliteTable("references", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  authors: text("authors").notNull(),
  year: integer("year").notNull(),
  sourceUrl: text("source_url").notNull().default(""),
  doi: text("doi").notNull().default(""),
  abstract: text("abstract").notNull().default(""),
  tags: text("tags").notNull().default("[]"),
  bibtex: text("bibtex").notNull().default(""),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(CURRENT_TIMESTAMP)`),
});

export const notes = sqliteTable("notes", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  content: text("content").notNull().default(""),
  updatedAt: text("updated_at")
    .notNull()
    .default("2026-12-01 00:00:00")
    .$defaultFn(() => new Date().toISOString().slice(0, 19).replace("T", " ")),
});

export const graphNodes = sqliteTable("graph_nodes", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  type: text("type", {
    enum: [
      "hypothesis",
      "paper",
      "dataset",
      "task",
      "service",
      "api",
      "spec",
      "bug",
    ],
  }).notNull(),
  label: text("label").notNull(),
  refId: text("ref_id"),
  posX: real("pos_x").notNull().default(0),
  posY: real("pos_y").notNull().default(0),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(false),
  updatedAt: text("updated_at")
    .notNull()
    .default("2026-12-01 00:00:00")
    .$defaultFn(() => new Date().toISOString().slice(0, 19).replace("T", " ")),
});

export const graphEdges = sqliteTable("graph_edges", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  sourceNodeId: text("source_node_id")
    .notNull()
    .references(() => graphNodes.id, { onDelete: "cascade" }),
  targetNodeId: text("target_node_id")
    .notNull()
    .references(() => graphNodes.id, { onDelete: "cascade" }),
  label: text("label").notNull().default(""),
});

export const comments = sqliteTable("comments", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  taskId: text("task_id").references(() => tasks.id, { onDelete: "cascade" }),
  authorUserId: text("author_user_id").references(() => user.id, {
    onDelete: "set null",
  }),
  authorName: text("author_name").notNull(),
  authorRole: text("author_role", {
    enum: ["LEAD", "DEVELOPER", "RESEARCHER", "REVIEWER"],
  })
    .notNull()
    .default("RESEARCHER"),
  body: text("body").notNull(),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(CURRENT_TIMESTAMP)`),
});

export const apiEndpoints = sqliteTable("api_endpoints", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  method: text("method", {
    enum: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  })
    .notNull()
    .default("GET"),
  url: text("url").notNull(),
  headersJson: text("headers_json").notNull().default("[]"),
  body: text("body").notNull().default(""),
  linkedNodeId: text("linked_node_id").references(() => graphNodes.id, {
    onDelete: "set null",
  }),
  createdBy: text("created_by").references(() => user.id, {
    onDelete: "set null",
  }),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(CURRENT_TIMESTAMP)`),
  updatedAt: text("updated_at")
    .notNull()
    .default("2026-12-01 00:00:00")
    .$defaultFn(() => new Date().toISOString().slice(0, 19).replace("T", " ")),
});

// ============================================================================
// Drizzle Relations
// ============================================================================

export const userRelations = relations(user, ({ many }) => ({
  memberships: many(workspaceMembers),
  sentInvites: many(workspaceInvites, { relationName: "inviteSender" }),
  receivedInvites: many(workspaceInvites, { relationName: "inviteRecipient" }),
}));

export const workspacesRelations = relations(workspaces, ({ one, many }) => ({
  creator: one(user, {
    fields: [workspaces.createdByUserId],
    references: [user.id],
  }),
  members: many(workspaceMembers),
  invites: many(workspaceInvites),
  milestones: many(milestones),
  tasks: many(tasks),
  references: many(references),
  notes: many(notes),
  graphNodes: many(graphNodes),
  graphEdges: many(graphEdges),
  comments: many(comments),
  apiEndpoints: many(apiEndpoints),
}));

export const workspaceMembersRelations = relations(
  workspaceMembers,
  ({ one }) => ({
    workspace: one(workspaces, {
      fields: [workspaceMembers.workspaceId],
      references: [workspaces.id],
    }),
    user: one(user, {
      fields: [workspaceMembers.userId],
      references: [user.id],
    }),
  })
);

export const workspaceInvitesRelations = relations(
  workspaceInvites,
  ({ one }) => ({
    workspace: one(workspaces, {
      fields: [workspaceInvites.workspaceId],
      references: [workspaces.id],
    }),
    invitedBy: one(user, {
      fields: [workspaceInvites.invitedByUserId],
      references: [user.id],
      relationName: "inviteSender",
    }),
    invitedUser: one(user, {
      fields: [workspaceInvites.invitedUserId],
      references: [user.id],
      relationName: "inviteRecipient",
    }),
  })
);

export const milestonesRelations = relations(milestones, ({ one }) => ({
  workspace: one(workspaces, {
    fields: [milestones.workspaceId],
    references: [workspaces.id],
  }),
}));

export const tasksRelations = relations(tasks, ({ one, many }) => ({
  workspace: one(workspaces, {
    fields: [tasks.workspaceId],
    references: [workspaces.id],
  }),
  assignee: one(user, {
    fields: [tasks.assigneeUserId],
    references: [user.id],
  }),
  comments: many(comments),
}));

export const referencesRelations = relations(references, ({ one }) => ({
  workspace: one(workspaces, {
    fields: [references.workspaceId],
    references: [workspaces.id],
  }),
}));

export const notesRelations = relations(notes, ({ one }) => ({
  workspace: one(workspaces, {
    fields: [notes.workspaceId],
    references: [workspaces.id],
  }),
}));

export const graphNodesRelations = relations(graphNodes, ({ one, many }) => ({
  workspace: one(workspaces, {
    fields: [graphNodes.workspaceId],
    references: [workspaces.id],
  }),
  outgoingEdges: many(graphEdges, { relationName: "edgeSource" }),
  incomingEdges: many(graphEdges, { relationName: "edgeTarget" }),
}));

export const graphEdgesRelations = relations(graphEdges, ({ one }) => ({
  workspace: one(workspaces, {
    fields: [graphEdges.workspaceId],
    references: [workspaces.id],
  }),
  sourceNode: one(graphNodes, {
    fields: [graphEdges.sourceNodeId],
    references: [graphNodes.id],
    relationName: "edgeSource",
  }),
  targetNode: one(graphNodes, {
    fields: [graphEdges.targetNodeId],
    references: [graphNodes.id],
    relationName: "edgeTarget",
  }),
}));

export const commentsRelations = relations(comments, ({ one }) => ({
  workspace: one(workspaces, {
    fields: [comments.workspaceId],
    references: [workspaces.id],
  }),
  task: one(tasks, {
    fields: [comments.taskId],
    references: [tasks.id],
  }),
  author: one(user, {
    fields: [comments.authorUserId],
    references: [user.id],
  }),
}));

export const apiEndpointsRelations = relations(apiEndpoints, ({ one }) => ({
  workspace: one(workspaces, {
    fields: [apiEndpoints.workspaceId],
    references: [workspaces.id],
  }),
  linkedNode: one(graphNodes, {
    fields: [apiEndpoints.linkedNodeId],
    references: [graphNodes.id],
  }),
  creator: one(user, {
    fields: [apiEndpoints.createdBy],
    references: [user.id],
  }),
}));
