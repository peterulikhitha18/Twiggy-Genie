"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { OrderPreviewOut } from "@/lib/types";

interface OrderPreviewModalProps {
  open: boolean;
  preview: OrderPreviewOut | null;
  loading: boolean;
  staleOrExpiredError: string | null;
  onClose: () => void;
  onRefreshPreview: () => Promise<void>;
  onProceedToConfirm: () => void;
}

function parseUtcTimestamp(iso: string): number {
  const hasTz = /(?:Z|[+-]\d{2}:\d{2})$/i.test(iso);
  return new Date(hasTz ? iso : `${iso}Z`).getTime();
}

function formatCountdown(expiresAtIso: string): {
  secondsLeft: number;
  label: string;
} {
  const diffMs = parseUtcTimestamp(expiresAtIso) - Date.now();
  const secondsLeft = Math.max(0, Math.floor(diffMs / 1000));
  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  return {
    secondsLeft,
    label: `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`,
  };
}

export function OrderPreviewModal({
  open,
  preview,
  loading,
  staleOrExpiredError,
  onClose,
  onRefreshPreview,
  onProceedToConfirm,
}: OrderPreviewModalProps) {
  const [countdown, setCountdown] = useState<{
    secondsLeft: number;
    label: string;
  }>({ secondsLeft: 300, label: "05:00" });

  useEffect(() => {
    if (!open || !preview) return;
    setCountdown(formatCountdown(preview.expires_at));
    const timer = window.setInterval(() => {
      setCountdown(formatCountdown(preview.expires_at));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, preview]);

  if (!preview) return null;

  const isExpired = countdown.secondsLeft <= 0;
  const needsRefresh = isExpired || Boolean(staleOrExpiredError);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <DialogTitle>Order Preview &amp; Price Breakdown</DialogTitle>
            <Badge variant={isExpired ? "danger" : "orange"} className="font-mono tabular-nums">
              <Clock className="h-3 w-3" />
              {isExpired ? "Expired" : `Expires in ${countdown.label}`}
            </Badge>
          </div>
          <DialogDescription>
            {preview.restaurant_name} · Estimated delivery in{" "}
            <span className="font-semibold text-[#1F2937] tabular-nums">
              {preview.estimated_eta_minutes} mins
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          <div className="rounded-xl border border-[#E8DFD1] bg-[#FBF8F3] p-3 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-[#1F2937]">
              <MapPin className="h-3.5 w-3.5 text-[#F97316]" />
              <span>
                {String(
                  preview.delivery_address_snapshot.label || "Delivery Address"
                )}
              </span>
            </div>
            <p className="mt-0.5 text-[#57534E]">
              {String(preview.delivery_address_snapshot.address_line || "")},{" "}
              {String(preview.delivery_address_snapshot.city || "")}
            </p>
          </div>

          <div className="rounded-xl border border-[#E8DFD1] bg-white p-3.5 space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-[#78716C]">
              Items
            </h4>
            <div className="divide-y divide-[#E8DFD1]">
              {preview.items.map((item) => (
                <div
                  key={item.cart_item_id}
                  className="flex items-center justify-between py-2 text-xs"
                >
                  <span>
                    {item.quantity}x {item.name}
                  </span>
                  <span className="font-medium tabular-nums">
                    ₹{item.line_total_inr.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>

            <div className="border-t border-[#E8DFD1] pt-2.5 space-y-1.5 text-xs text-[#57534E]">
              <div className="flex justify-between">
                <span>Item Subtotal</span>
                <span className="tabular-nums">
                  ₹{(preview.price_breakdown.item_subtotal_paise / 100).toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Delivery Fee</span>
                <span className="tabular-nums">
                  ₹{(preview.price_breakdown.delivery_fee_paise / 100).toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Taxes (5% GST)</span>
                <span className="tabular-nums">
                  ₹{(preview.price_breakdown.taxes_paise / 100).toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#E8DFD1] pt-2 text-sm font-bold text-[#1F2937]">
                <span>Grand Total</span>
                <span className="tabular-nums">
                  ₹{preview.price_breakdown.grand_total_inr.toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              {preview.safety_check.status === "PASS" ? (
                <Badge variant="safe">
                  <CheckCircle2 className="h-3 w-3" />
                  Safety: PASS
                </Badge>
              ) : preview.safety_check.status === "WARN" ? (
                <Badge variant="warn">
                  <AlertTriangle className="h-3 w-3" />
                  Safety: WARN
                </Badge>
              ) : (
                <Badge variant="danger">
                  <ShieldAlert className="h-3 w-3" />
                  Safety: BLOCK
                </Badge>
              )}

              {preview.requires_high_value_reconfirmation && (
                <Badge variant="warn">
                  &gt; ₹2,000 Second Confirmation Required
                </Badge>
              )}
            </div>

            {preview.safety_check.warnings.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-[#FEF3C7] p-3 text-xs text-[#B45309] space-y-1">
                {preview.safety_check.warnings.map((w, idx) => (
                  <p key={idx}>• {w}</p>
                ))}
              </div>
            )}

            {!preview.budget_check.passed && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-[#FEF3C7] p-3 text-xs text-[#B45309]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  This order exceeds your budget (₹
                  {((preview.budget_check.budget_paise ?? 0) / 100).toFixed(0)})
                  by{" "}
                  <strong className="tabular-nums">
                    ₹{((preview.budget_check.delta_paise ?? 0) / 100).toFixed(2)}
                  </strong>
                  .
                </span>
              </div>
            )}

            {needsRefresh && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-[#FEE2E2] p-3 text-xs text-[#B91C1C]"
              >
                <span>
                  {staleOrExpiredError ||
                    "Preview confirmation ID has expired. Refresh preview to continue."}
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void onRefreshPreview()}
                  disabled={loading}
                >
                  {loading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  Refresh Preview
                </Button>
              </div>
            )}
          </div>

          <p className="font-mono text-[11px] text-[#78716C] break-all">
            Confirmation ID: {preview.confirmation_id}
          </p>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Edit Cart
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={needsRefresh || loading}
              onClick={onProceedToConfirm}
            >
              Proceed to Confirm
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
