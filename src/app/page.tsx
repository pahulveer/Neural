import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { workspaceMembers } from "@/db/schema";
import { getCurrentUser } from "@/lib/workspace-auth";

async function RootRedirect(): Promise<React.ReactNode> {
  await connection();
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const [firstMembership] = await db
    .select({ workspaceId: workspaceMembers.workspaceId })
    .from(workspaceMembers)
    .where(eq(workspaceMembers.userId, user.id))
    .limit(1);

  if (firstMembership) {
    redirect(`/w/${firstMembership.workspaceId}`);
  }

  redirect("/projects");
  return null;
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <RootRedirect />
    </Suspense>
  );
}
