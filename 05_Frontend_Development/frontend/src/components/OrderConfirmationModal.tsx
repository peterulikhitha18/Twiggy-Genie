"use client";

import React from "react";
import { AlertCircle, CheckCircle2, Loader2, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { OrderPreviewOut } from "@/lib/types";

interface OrderConfirmationModalProps {
  open: boolean;
  preview: OrderPreviewOut | null;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onConfirmPlaceOrder: () => Promise<void>;
}

export function OrderConfirmationModal({
  open,
  preview,
  submitting,
  error,
  onClose,
  onConfirmPlaceOrder,
}: OrderConfirmationModalProps) {
  if (!preview) return null;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !submitting && onClose()}>
      <DialogContent>
        <DialogHeader>
          <div className="mb-1 flex items-center gap-2 text-[#F97316]">
            <ShieldCheck className="h-5 w-5" />
            <span className="text-xs font-semibold uppercase tracking-wide">
              Explicit Order Confirmation
            </span>
          </div>
          <DialogTitle>Confirm &amp; Place Your Order</DialogTitle>
          <DialogDescription>
            Review the verified details below. Clicking confirm will place your
            order with {preview.restaurant_name}.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          <div className="rounded-xl border border-[#E8DFD1] bg-[#FBF8F3] p-4 space-y-2">
            <div className="flex justify-between">
              <span className="text-[#57534E]">Restaurant</span>
              <span className="font-semibold text-[#1F2937]">
                {preview.restaurant_name}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#57534E]">Items</span>
              <span className="font-medium tabular-nums">
                {preview.items.reduce((acc, i) => acc + i.quantity, 0)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#57534E]">Estimated ETA</span>
              <span className="font-medium tabular-nums">
                {preview.estimated_eta_minutes} mins
              </span>
            </div>
            <div className="flex justify-between border-t border-[#E8DFD1] pt-2 text-base font-bold text-[#1F2937]">
              <span>Total Payable</span>
              <span className="tabular-nums">
                ₹{preview.price_breakdown.grand_total_inr.toFixed(2)}
              </span>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-[#FEE2E2] p-3 text-xs text-[#B91C1C]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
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
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={submitting}
              onClick={() => void onConfirmPlaceOrder()}
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Placing Order...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Confirm &amp; Place Order
                </>
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
