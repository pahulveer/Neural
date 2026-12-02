import { NextRequest, NextResponse } from "next/server";
import { like, or } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema";
import { getCurrentUser } from "@/lib/workspace-auth";

export async function GET(req: NextRequest) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const raw = req.nextUrl.searchParams.get("q") ?? "";
  const query = raw.replace(/^@/, "").trim();
  if (query.length < 1) {
    return NextResponse.json({ users: [] });
  }

  const pattern = `%${query}%`;
  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      username: user.username,
    })
    .from(user)
    .where(or(like(user.username, pattern), like(user.name, pattern)))
    .limit(8);

  return NextResponse.json({
    users: rows.filter((u) => u.id !== currentUser.id),
  });
}
