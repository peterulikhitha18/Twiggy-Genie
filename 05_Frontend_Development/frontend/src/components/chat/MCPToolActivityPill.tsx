"use client";

import React from "react";
import { AlertCircle, CheckCircle2, Loader2, Wrench } from "lucide-react";

import { cn } from "@/lib/utils";

export interface ToolActivityItem {
  id: string;
  tool: string;
  status: "running" | "done" | "error";
  summary?: string;
}

const TOOL_LABELS: Record<string, string> = {
  search_restaurants: "Searching restaurants",
  get_menu: "Loading menu & safety",
  add_to_cart: "Updating cart",
  view_cart: "Checking cart",
  preview_order: "Generating order preview",
  place_order: "Verifying order placement",
  track_order: "Tracking order status",
  cancel_order: "Cancelling order",
};

export function MCPToolActivityPill({ item }: { item: ToolActivityItem }) {
  const label = TOOL_LABELS[item.tool] || item.tool;

  return (
    <div
      role="status"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        item.status === "running"
          ? "border-orange-200 bg-[#FFF7ED] text-[#EA580C]"
          : item.status === "done"
            ? "border-green-200 bg-[#DCFCE7] text-[#15803D]"
            : "border-red-200 bg-[#FEE2E2] text-[#B91C1C]"
      )}
    >
      {item.status === "running" ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
      ) : item.status === "done" ? (
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
      ) : (
        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
      )}
      <Wrench className="h-3 w-3 opacity-70 shrink-0" />
      <span className="font-mono text-[11px]">{item.tool}</span>
      <span className="hidden sm:inline text-[11px] opacity-85">
        · {item.summary || label}
      </span>
    </div>
  );
}
