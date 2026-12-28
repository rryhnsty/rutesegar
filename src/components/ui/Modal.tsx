"use client";

import { useEffect, useId, type ReactNode } from "react";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  description?: string;
  disableClose?: boolean;
  role?: "dialog" | "alertdialog";
  children: ReactNode;
  footer?: ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  eyebrow,
  description,
  disableClose = false,
  role = "dialog",
  children,
  footer,
}: ModalProps) {
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !disableClose) {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, disableClose, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-ink/45 p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !disableClose) {
          onClose();
        }
      }}
    >
      <section
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border border-border-warm bg-cream p-5 md:p-6 shadow-xl"
      >
        <button
          type="button"
          onClick={onClose}
          disabled={disableClose}
          aria-label="Tutup"
          className="absolute top-3 right-3 inline-flex h-10 w-10 items-center justify-center rounded-lg text-lg font-semibold text-ink-muted hover:bg-wheat hover:text-ink disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          ×
        </button>

        <div className="pr-10">
          {eyebrow ? (
            <p className="text-xs font-semibold uppercase tracking-wider text-accent-hover">
              {eyebrow}
            </p>
          ) : null}
          <h2 id={titleId} className="mt-1 text-lg font-semibold text-ink">
            {title}
          </h2>
          {description ? (
            <p id={descriptionId} className="mt-1 text-xs text-ink-muted">
              {description}
            </p>
          ) : null}
        </div>

        <div className="mt-4">{children}</div>

        {footer ? (
          <div className="mt-5 flex flex-col-reverse gap-2.5 border-t border-border-warm pt-4 sm:flex-row sm:justify-end">
            {footer}
          </div>
        ) : null}
      </section>
    </div>
  );
}
