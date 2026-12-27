"use client";

import React from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  Clock,
  ExternalLink,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Square,
  Star,
  Volume2,
} from "lucide-react";

import { SafetyBadge, VegIndicator } from "@/components/DishCard";
import {
  MCPToolActivityPill,
  type ToolActivityItem,
} from "@/components/chat/MCPToolActivityPill";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { DishOut, OrderPreviewOut, RestaurantOut } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface ChatUIMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  isStreaming?: boolean;
  tools?: ToolActivityItem[];
  restaurants?: RestaurantOut[];
  dishes?: DishOut[];
  preview?: OrderPreviewOut;
  error?: string;
}

interface ChatMessageBubbleProps {
  message: ChatUIMessage;
  onAddToCart: (restaurantId: string, dish: DishOut) => void;
  onReviewPreview: (preview: OrderPreviewOut) => void;
  onRetry?: () => void;
  isSpeaking?: boolean;
  isSpeechSupported?: boolean;
  onToggleSpeak?: (messageId: string, text: string) => void;
}

export function ChatMessageBubble({
  message,
  onAddToCart,
  onReviewPreview,
  onRetry,
  isSpeaking = false,
  isSpeechSupported = true,
  onToggleSpeak,
}: ChatMessageBubbleProps) {
  const isUser = message.role === "user";

  return (
    <div
      className={cn(
        "flex w-full",
        isUser ? "justify-end" : "justify-start"
      )}
    >
      <div
        className={cn(
          "max-w-[92%] sm:max-w-[85%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed",
          isUser
            ? "bg-[#F5EFE6] border border-[#E8DFD1] text-[#1F2937]"
            : "bg-white border border-[#E8DFD1] text-[#1F2937] shadow-[0_1px_3px_rgba(31,41,55,0.06)] space-y-3"
        )}
      >
        {!isUser && (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F97316]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Twiggy Genie</span>
            </div>
            {message.content && !message.isStreaming && onToggleSpeak && (
              <button
                type="button"
                onClick={() => onToggleSpeak(message.id, message.content)}
                aria-label={
                  isSpeaking ? "Stop speaking response" : "Listen to response"
                }
                aria-pressed={isSpeaking}
                title={
                  !isSpeechSupported
                    ? "Voice playback is not supported in this browser"
                    : isSpeaking
                      ? "Stop speaking"
                      : "Listen to response"
                }
                className={cn(
                  "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                  isSpeaking
                    ? "border-[#F97316] bg-[#FFF7ED] text-[#EA580C]"
                    : "border-[#E8DFD1] bg-[#FBF8F3] text-[#57534E] hover:border-[#F97316] hover:bg-[#FFF7ED] hover:text-[#EA580C]"
                )}
              >
                {isSpeaking ? (
                  <>
                    <Square className="h-3 w-3 fill-current" />
                    <span>Stop</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Listen</span>
                  </>
                )}
              </button>
            )}
          </div>
        )}

        {message.tools && message.tools.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {message.tools.map((t) => (
              <MCPToolActivityPill key={t.id} item={t} />
            ))}
          </div>
        )}

        {message.content ? (
          <div className="whitespace-pre-wrap break-words">{message.content}</div>
        ) : message.isStreaming ? (
          <div className="flex items-center gap-1.5 text-xs text-[#78716C]">
            <span className="h-2 w-2 rounded-full bg-[#F97316] animate-pulse" />
            <span>Thinking...</span>
          </div>
        ) : null}

        {message.restaurants && message.restaurants.length > 0 && (
          <div className="grid gap-2.5 sm:grid-cols-2 pt-1">
            {message.restaurants.slice(0, 4).map((r) => (
              <div
                key={r.id}
                className="rounded-xl border border-[#E8DFD1] bg-[#FBF8F3] p-3 text-xs space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#1F2937] text-sm">
                      {r.name}
                    </p>
                    <p className="text-[#57534E]">
                      {r.cuisine} · {"₹".repeat(Math.max(1, r.price_band))}
                    </p>
                  </div>
                  {r.is_open ? (
                    <Badge variant="safe">Open</Badge>
                  ) : (
                    <Badge variant="danger">Closed</Badge>
                  )}
                </div>
                <div className="flex items-center justify-between text-[#57534E] tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                    {r.rating.toFixed(1)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3 text-[#F97316]" />
                    {r.estimated_eta_minutes}m
                  </span>
                  <Link
                    href={`/restaurants/${r.id}`}
                    className="inline-flex items-center gap-1 font-semibold text-[#F97316] hover:underline"
                  >
                    View Menu
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}

        {message.dishes && message.dishes.length > 0 && (
          <div className="grid gap-2.5 sm:grid-cols-2 pt-1">
            {message.dishes.slice(0, 6).map((d) => {
              const blocked = !d.is_available || d.safety_status === "BLOCK";
              return (
                <div
                  key={d.id}
                  className="rounded-xl border border-[#E8DFD1] bg-[#FBF8F3] p-3 text-xs space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <p className="font-semibold text-[#1F2937] text-sm">
                        {d.name}
                      </p>
                      <div className="flex flex-wrap gap-1">
                        <VegIndicator vegType={d.veg_type} />
                        <SafetyBadge status={d.safety_status} />
                      </div>
                    </div>
                    <span className="font-bold text-[#1F2937] tabular-nums">
                      ₹{d.price_inr.toFixed(0)}
                    </span>
                  </div>

                  {!d.allergen_data_verified && (
                    <p className="flex items-center gap-1 text-[11px] text-[#B45309]">
                      <AlertTriangle className="h-3 w-3 shrink-0" />
                      Allergens unverified
                    </p>
                  )}

                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    className="w-full h-8 text-xs"
                    disabled={blocked}
                    onClick={() => onAddToCart(d.restaurant_id, d)}
                  >
                    <Plus className="h-3 w-3" />
                    {blocked ? "Unavailable / Blocked" : "Add to Cart"}
                  </Button>
                </div>
              );
            })}
          </div>
        )}

        {message.preview && (
          <div className="rounded-xl border border-orange-200 bg-[#FFF7ED] p-3.5 text-xs space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-semibold text-[#1F2937]">
                <ShieldCheck className="h-4 w-4 text-[#F97316]" />
                <span>Order Preview Ready · {message.preview.restaurant_name}</span>
              </div>
              <span className="font-bold text-[#1F2937] tabular-nums">
                ₹{message.preview.price_breakdown.grand_total_inr.toFixed(2)}
              </span>
            </div>
            <p className="text-[#57534E]">
              {message.preview.items.length} item(s) · ETA{" "}
              {message.preview.estimated_eta_minutes} mins · Safety{" "}
              {message.preview.safety_check.status}
              {message.preview.requires_high_value_reconfirmation &&
                " · > ₹2,000 2nd confirmation required"}
            </p>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => onReviewPreview(message.preview!)}
            >
              Review &amp; Confirm Order
            </Button>
          </div>
        )}

        {message.error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-[#FEE2E2] p-3 text-xs text-[#B91C1C]"
          >
            <div className="flex items-center gap-1.5">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{message.error}</span>
            </div>
            {onRetry && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onRetry}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
