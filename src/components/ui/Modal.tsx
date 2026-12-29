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
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#222222]/45 p-4"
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
        className="relative w-full max-w-[460px] max-h-[90vh] overflow-y-auto border border-[#D5D5D5] bg-white p-6"
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#EAEAEA]">
          <div className="min-w-0">
            {eyebrow ? (
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.06em] text-[#8E7462] mb-0.5">
                {eyebrow}
              </p>
            ) : null}
            <h2 id={titleId} className="m-0 text-[1.02rem] font-semibold text-[#222222]">
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className="mt-1 text-[0.74rem] text-[#666666]">
                {description}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={disableClose}
            aria-label="Tutup"
            className="text-[1.4rem] leading-none text-[#666666] hover:text-[#222222] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0 focus:outline-none"
          >
            &times;
          </button>
        </div>

        <div className="mt-4">{children}</div>

        {footer ? (
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            {footer}
          </div>
        ) : null}
      </section>
    </div>
  );
}
