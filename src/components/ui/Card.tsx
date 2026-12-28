import type { HTMLAttributes } from "react";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: "wheat" | "surface";
}

export function Card({
  variant = "wheat",
  className = "",
  children,
  ...props
}: CardProps) {
  const bgClass = variant === "surface" ? "bg-white" : "bg-wheat";
  return (
    <div
      className={`rounded-xl border border-border-warm ${bgClass} p-4 md:p-5 h-full flex flex-col ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
