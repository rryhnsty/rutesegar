import {
  forwardRef,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

export const fieldBaseClass =
  "w-full h-10 rounded-lg border border-border-warm bg-white px-3 text-sm text-ink placeholder:text-ink-muted/70 transition-colors focus:outline-none focus:border-accent-hover focus:ring-2 focus:ring-accent/25 disabled:opacity-60 disabled:cursor-not-allowed";

export const Input = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement>
>(function Input({ className = "", ...props }, ref) {
  return <input ref={ref} className={`${fieldBaseClass} ${className}`} {...props} />;
});

export const Select = forwardRef<
  HTMLSelectElement,
  SelectHTMLAttributes<HTMLSelectElement>
>(function Select({ className = "", children, ...props }, ref) {
  return (
    <select ref={ref} className={`${fieldBaseClass} ${className}`} {...props}>
      {children}
    </select>
  );
});

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className = "", ...props }, ref) {
  return (
    <textarea
      ref={ref}
      className={`w-full rounded-lg border border-border-warm bg-white p-3 text-sm text-ink placeholder:text-ink-muted/70 transition-colors focus:outline-none focus:border-accent-hover focus:ring-2 focus:ring-accent/25 disabled:opacity-60 ${className}`}
      {...props}
    />
  );
});
