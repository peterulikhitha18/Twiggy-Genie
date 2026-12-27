"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, Loader2, ShieldAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { OrderPreviewOut } from "@/lib/types";

interface HighValueReconfirmModalProps {
  open: boolean;
  preview: OrderPreviewOut | null;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onConfirmHighValue: (grandTotalPaise: number) => Promise<void>;
}

export function HighValueReconfirmModal({
  open,
  preview,
  submitting,
  error,
  onClose,
  onConfirmHighValue,
}: HighValueReconfirmModalProps) {
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (open) {
      setChecked(false);
    }
  }, [open, preview?.confirmation_id]);

  if (!preview) return null;

  const formattedInr = preview.price_breakdown.grand_total_inr.toFixed(2);
  const itemCount = preview.items.reduce((acc, i) => acc + i.quantity, 0);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !submitting && onClose()}>
      <DialogContent role="alertdialog">
        <DialogHeader>
          <div className="mb-1 flex items-center gap-2 text-[#B45309]">
            <AlertTriangle className="h-5 w-5" />
            <span className="text-xs font-semibold uppercase tracking-wide">
              High-Value Order Confirmation (Above ₹2,000)
            </span>
          </div>
          <DialogTitle>Confirm High-Value Order</DialogTitle>
          <DialogDescription>
            Orders exceeding ₹2,000 require an explicit second confirmation
            bound to this exact total before placement.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          <div className="rounded-xl border border-amber-300 bg-[#FEF3C7] p-4 text-center space-y-1">
            <p className="text-xs font-medium text-[#B45309]">
              {preview.restaurant_name} · {itemCount} item
              {itemCount === 1 ? "" : "s"}
            </p>
            <p className="font-heading text-3xl font-bold text-[#1F2937] tabular-nums">
              ₹{formattedInr}
            </p>
            <p className="font-mono text-[11px] text-[#78716C]">
              Preview ID: {preview.confirmation_id}
            </p>
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-[#E8DFD1] bg-[#FBF8F3] p-3 text-xs text-[#1F2937] cursor-pointer">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#F97316]"
            />
            <span>
              I explicitly confirm I want to place this high-value order for{" "}
              <strong className="tabular-nums">₹{formattedInr}</strong>.
            </span>
          </label>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-[#FEE2E2] p-3 text-xs text-[#B91C1C]"
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={submitting}
              onClick={onClose}
            >
              Go Back
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={!checked || submitting}
              onClick={() =>
                void onConfirmHighValue(preview.price_breakdown.grand_total_paise)
              }
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Confirming...
                </>
              ) : (
                `Yes, Confirm ₹${formattedInr} Order`
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
