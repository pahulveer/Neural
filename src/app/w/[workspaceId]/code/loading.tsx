import React from "react";

export default function CodeLoading() {
  return (
    <div
      className="flex flex-col lg:flex-row gap-3 h-[calc(100vh-140px)] min-h-[540px]"
      aria-busy="true"
      aria-label="Loading Code IDE"
    >
      <div className="neo-inset w-full lg:w-[220px] h-48 lg:h-full animate-pulse" />
      <div className="neo-inset flex-1 h-72 lg:h-full animate-pulse" />
      <div className="neo-inset w-full lg:w-[360px] h-64 lg:h-full animate-pulse" />
    </div>
  );
}
