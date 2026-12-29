"use client";

import { useEffect, useRef, useState } from "react";
import { formatRupiah } from "@/lib/format";
import { Modal } from "./Modal";

export interface LossWarningInfo {
  perUnitLoss?: number;
  totalLoss?: number;
  detail?: string;
}

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "primary" | "danger" | "safe";
  lossWarning?: LossWarningInfo | null;
  errorMessage?: string | null;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  cancelLabel = "Batal",
  tone = "primary",
  lossWarning = null,
  errorMessage = null,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setSubmitting(false);
      setLocalError(null);
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      cancelRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  const activeError = localError ?? errorMessage;

  const handleConfirmClick = async () => {
    if (submitting) return;
    setSubmitting(true);
    setLocalError(null);
    try {
      await onConfirm();
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : "Aksi gagal dijalankan.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const confirmBtnCls =
    tone === "danger"
      ? "bg-[#D91E26] hover:bg-[#B81920] text-white"
      : tone === "safe"
        ? "bg-[#2E6A3B] hover:bg-[#23542E] text-white"
        : "bg-[#E5A93B] hover:bg-[#CE9124] text-white";

  return (
    <Modal
      open={open}
      onClose={onClose}
      disableClose={submitting}
      role="alertdialog"
      title={title}
      footer={
        <>
          <button
            ref={cancelRef}
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="border border-[#D5D5D5] bg-white text-[#333333] hover:border-[#222222] disabled:opacity-50 text-[0.76rem] font-medium px-4 py-2 rounded-[2px] cursor-pointer focus:outline-none"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => void handleConfirmClick()}
            disabled={submitting}
            className={`${confirmBtnCls} disabled:opacity-60 text-[0.78rem] font-semibold px-5 py-2 rounded-[2px] cursor-pointer focus:outline-none`}
          >
            {submitting ? "Memproses..." : confirmLabel}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="m-0 text-[0.8rem] text-[#666666] leading-[1.6]">
          {description}
        </p>

        {lossWarning ? (
          <div
            role="alert"
            className="border-l-[3px] border-l-[#D91E26] bg-[#FDF2F2] p-3 text-[0.76rem] text-[#D91E26] space-y-1"
          >
            <p className="font-semibold">
              Peringatan: Harga promo berada di bawah HPP (rugi modal).
            </p>
            <p className="text-[0.72rem] tabular-nums">
              {typeof lossWarning.perUnitLoss === "number" &&
              lossWarning.perUnitLoss > 0
                ? `Rugi per unit: ${formatRupiah(lossWarning.perUnitLoss)}`
                : null}
              {typeof lossWarning.perUnitLoss === "number" &&
              lossWarning.perUnitLoss > 0 &&
              typeof lossWarning.totalLoss === "number" &&
              lossWarning.totalLoss > 0
                ? " · "
                : null}
              {typeof lossWarning.totalLoss === "number" &&
              lossWarning.totalLoss > 0
                ? `Perkiraan total rugi: ${formatRupiah(lossWarning.totalLoss)}`
                : null}
            </p>
            {lossWarning.detail ? (
              <p className="text-[0.72rem]">{lossWarning.detail}</p>
            ) : null}
          </div>
        ) : null}

        {activeError ? (
          <div
            role="alert"
            className="border-l-[3px] border-l-[#D91E26] bg-[#FDF2F2] p-3 text-[0.74rem] font-medium text-[#D91E26]"
          >
            {activeError}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
