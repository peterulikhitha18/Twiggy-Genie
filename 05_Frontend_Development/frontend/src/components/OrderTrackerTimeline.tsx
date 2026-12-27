"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  Clock,
  Loader2,
  XCircle,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { OrderOut } from "@/lib/types";
import { cn } from "@/lib/utils";

const ORDER_STAGES = [
  { key: "PLACED", label: "Order Placed" },
  { key: "ACCEPTED", label: "Restaurant Accepted" },
  { key: "PREPARING", label: "Preparing Your Food" },
  { key: "OUT_FOR_DELIVERY", label: "Out for Delivery" },
  { key: "DELIVERED", label: "Delivered" },
] as const;

interface OrderTrackerTimelineProps {
  order: OrderOut;
  restaurantName?: string;
  cancelling: boolean;
  cancelError: string | null;
  onCancelOrder: (reason: string) => Promise<void>;
}

export function OrderTrackerTimeline({
  order,
  restaurantName,
  cancelling,
  cancelError,
  onCancelOrder,
}: OrderTrackerTimelineProps) {
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState("");

  const isCancelled = order.status === "CANCELLED";
  const currentIdx = ORDER_STAGES.findIndex((s) => s.key === order.status);

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) return;
    await onCancelOrder(reason.trim());
    setCancelOpen(false);
    setReason("");
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>Order Status</CardTitle>
            {isCancelled ? (
              <Badge variant="danger">CANCELLED</Badge>
            ) : order.status === "DELIVERED" ? (
              <Badge variant="safe">DELIVERED</Badge>
            ) : (
              <Badge variant="info">{order.status}</Badge>
            )}
          </div>
          <p className="mt-1 text-xs font-medium text-[#1F2937]">
            {restaurantName || `Restaurant ${order.restaurant_id}`} ·{" "}
            <span className="font-mono text-[#78716C]">
              #{order.order_id.slice(0, 8)}
            </span>
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-[#57534E] tabular-nums">
            <Clock className="h-3.5 w-3.5 text-[#F97316]" />
            {order.status === "DELIVERED"
              ? "Order delivered"
              : isCancelled
                ? "Order cancelled"
                : `Estimated Delivery: ${order.estimated_eta_minutes} mins`}
          </p>
        </div>

        <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
          <DialogTrigger asChild>
            <Button
              variant="destructive"
              size="sm"
              disabled={!order.cancellable || isCancelled || cancelling}
              title={
                order.cancellable
                  ? "Cancel this order"
                  : "Orders can only be cancelled in PLACED or ACCEPTED status"
              }
            >
              Cancel Order
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Cancel Order</DialogTitle>
              <DialogDescription>
                Provide a reason to cancel this order. Cancellation is only
                permitted while the order is PLACED or ACCEPTED.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleConfirmCancel} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="cancel-reason" className="text-sm font-medium">
                  Cancellation Reason
                </label>
                <Input
                  id="cancel-reason"
                  required
                  minLength={1}
                  maxLength={500}
                  placeholder="Changed my mind / ordered by mistake"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setCancelOpen(false)}
                >
                  Keep Order
                </Button>
                <Button
                  type="submit"
                  variant="destructive"
                  disabled={cancelling || !reason.trim()}
                >
                  {cancelling ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Cancelling...
                    </>
                  ) : (
                    "Confirm Cancellation"
                  )}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </CardHeader>

      <CardContent className="space-y-4">
        {cancelError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-[#FEE2E2] p-3 text-xs text-[#B91C1C]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{cancelError}</span>
          </div>
        )}

        {isCancelled ? (
          <div className="flex items-center gap-3 rounded-xl border border-red-200 bg-[#FEE2E2] p-4 text-sm text-[#B91C1C]">
            <XCircle className="h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">This order has been cancelled.</p>
              <p className="text-xs">
                Check the status history below for the recorded cancellation
                reason.
              </p>
            </div>
          </div>
        ) : (
          <ol className="grid gap-3 sm:grid-cols-5" aria-label="Order stages">
            {ORDER_STAGES.map((stage, idx) => {
              const completed = currentIdx > idx || order.status === "DELIVERED";
              const active = currentIdx === idx && order.status !== "DELIVERED";
              const stateLabel = completed
                ? "Completed"
                : active
                  ? "In Progress"
                  : "Upcoming";
              return (
                <li
                  key={stage.key}
                  aria-current={active ? "step" : undefined}
                  data-stage-state={
                    completed ? "completed" : active ? "current" : "upcoming"
                  }
                  className={cn(
                    "rounded-xl border p-3 transition-colors",
                    completed
                      ? "border-green-200 bg-[#DCFCE7]/60 text-[#15803D]"
                      : active
                        ? "border-[#F97316] bg-[#FFF7ED] text-[#EA580C] shadow-[0_1px_4px_rgba(249,115,22,0.16)]"
                        : "border-[#E8DFD1] bg-[#FBF8F3] text-[#78716C]"
                  )}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    {completed ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                    ) : active ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                    ) : (
                      <Circle className="h-4 w-4 shrink-0" />
                    )}
                    <span>{stage.label}</span>
                  </div>
                  <p className="mt-1 text-[10px] font-medium opacity-80">
                    {stateLabel}
                  </p>
                </li>
              );
            })}
          </ol>
        )}

        {!order.cancellable && !isCancelled && order.status !== "DELIVERED" && (
          <p className="text-xs text-[#78716C]">
            Cancellation is disabled because the kitchen has already started
            preparing your order ({order.status}).
          </p>
        )}
      </CardContent>
    </Card>
  );
}
