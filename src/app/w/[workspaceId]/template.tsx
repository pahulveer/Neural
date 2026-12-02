import React from "react";

export default function WorkspaceTemplate({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="neo-page-transition">{children}</div>;
}
