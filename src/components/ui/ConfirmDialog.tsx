"use client";

import { useEffect, useRef, useState } from "react";
import { formatRupiah } from "@/lib/format";
import { Button, type ButtonVariant } from "./Button";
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
  const confirmVariant: ButtonVariant =
    tone === "danger" ? "danger" : tone === "safe" ? "safe" : "primary";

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

  return (
    <Modal
      open={open}
      onClose={onClose}
      disableClose={submitting}
      role="alertdialog"
      eyebrow="Konfirmasi tindakan"
      title={title}
      footer={
        <>
          <Button
            ref={cancelRef}
            variant="outline"
            onClick={onClose}
            disabled={submitting}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={confirmVariant}
            onClick={() => void handleConfirmClick()}
            disabled={submitting}
          >
            {submitting ? "Memproses..." : confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-ink leading-relaxed">{description}</p>

        {lossWarning ? (
          <div
            role="alert"
            className="rounded-lg border border-danger/35 bg-[#FBE3E3] p-3 text-sm text-danger space-y-1"
          >
            <p className="font-semibold">
              Peringatan: Harga promo berada di bawah HPP (rugi modal).
            </p>
            <p className="text-xs tabular-nums">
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
              <p className="text-xs">{lossWarning.detail}</p>
            ) : null}
          </div>
        ) : null}

        {activeError ? (
          <div
            role="alert"
            className="rounded-lg border border-danger/35 bg-[#FBE3E3] p-3 text-xs font-medium text-danger"
          >
            {activeError}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
