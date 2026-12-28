import type { HTMLAttributes } from "react";

export type BadgeVariant = "safe" | "warning" | "danger" | "neutral" | "accent";

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  safe: "bg-safe-bg text-safe border-safe/25",
  warning: "bg-warning-bg text-warning border-warning/25",
  danger: "bg-[#FBE3E3] text-danger border-danger/25",
  neutral: "bg-[#EFE5D8] text-ink-muted border-border-warm",
  accent: "bg-accent/20 text-accent-hover border-accent/40",
};

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

export function Badge({
  variant = "neutral",
  className = "",
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${BADGE_CLASSES[variant]} ${className}`}
      {...props}
    >
      {children}
    </span>
  );
}
