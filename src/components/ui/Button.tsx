import { forwardRef, type ButtonHTMLAttributes } from "react";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "danger"
  | "safe"
  | "ghost";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-accent text-ink border border-transparent hover:bg-accent-hover hover:text-cream",
  secondary:
    "bg-wheat text-ink border border-border-warm hover:bg-accent/25",
  outline:
    "bg-white text-ink border border-border-warm hover:bg-wheat/65",
  danger:
    "bg-danger text-cream border border-transparent hover:bg-[#7d2222]",
  safe:
    "bg-safe-bg text-safe border border-safe/30 hover:bg-safe hover:text-cream",
  ghost:
    "bg-transparent text-ink-muted border border-transparent hover:bg-wheat/60 hover:text-ink",
};

export function buttonClasses(
  variant: ButtonVariant = "primary",
  fullWidth = false,
  className = "",
): string {
  return [
    "inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors",
    "cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-hover",
    fullWidth ? "w-full" : "",
    VARIANT_CLASSES[variant],
    className,
  ]
    .filter(Boolean)
    .join(" ");
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", fullWidth = false, className = "", type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={buttonClasses(variant, fullWidth, className)}
      {...props}
    />
  );
});
