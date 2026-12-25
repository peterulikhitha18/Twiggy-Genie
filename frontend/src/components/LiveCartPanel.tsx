"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  Loader2,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCart } from "@/lib/cart-context";

function CartBody({ onAfterPreview }: { onAfterPreview?: () => void }) {
  const {
    cart,
    isLoading,
    isMutating,
    error,
    clearError,
    updateItemQty,
    removeItem,
    clearAll,
    previewLoading,
    requestPreview,
  } = useCart();

  const itemCount =
    cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E8DFD1]">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-4 w-4 text-[#F97316]" />
          <span className="font-heading text-base font-semibold text-[#1F2937]">
            Your Cart
          </span>
          {itemCount > 0 && (
            <span className="rounded-full bg-[#FFF7ED] px-2 py-0.5 text-xs font-semibold text-[#EA580C] tabular-nums">
              {itemCount}
            </span>
          )}
        </div>
        {cart && cart.items.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isMutating}
            onClick={() => void clearAll()}
            className="text-xs text-[#B91C1C] hover:bg-red-50"
          >
            Clear
          </Button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 flex items-start justify-between gap-2 rounded-xl border border-red-200 bg-[#FEE2E2] p-2.5 text-xs text-[#B91C1C]"
        >
          <div className="flex items-start gap-1.5">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={clearError}
            aria-label="Dismiss cart error"
            className="text-[#B91C1C] hover:opacity-75"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {isLoading && !cart ? (
        <div className="py-10 flex items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-[#F97316]" />
        </div>
      ) : !cart || cart.items.length === 0 ? (
        <div className="py-10 text-center space-y-2">
          <ShoppingBag className="mx-auto h-8 w-8 text-[#78716C]/60" />
          <p className="text-sm font-medium text-[#1F2937]">Your cart is empty</p>
          <p className="text-xs text-[#57534E]">
            Add dishes from an open restaurant menu or ask Genie for a
            recommendation.
          </p>
        </div>
      ) : (
        <>
          {cart.restaurant_name && (
            <p className="mt-3 text-xs font-semibold text-[#57534E]">
              From{" "}
              <span className="text-[#1F2937]">{cart.restaurant_name}</span>
            </p>
          )}

          <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto max-h-[45vh] pr-1">
            {cart.items.map((item) => (
              <div
                key={item.cart_item_id}
                className="rounded-xl border border-[#E8DFD1] bg-[#FBF8F3] p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-[#1F2937]">
                    {item.name}
                  </span>
                  <span className="text-xs font-bold text-[#1F2937] tabular-nums shrink-0">
                    ₹{item.line_total_inr.toFixed(2)}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1 rounded-lg border border-[#E8DFD1] bg-white px-1 py-0.5">
                    <button
                      type="button"
                      disabled={isMutating || item.quantity <= 1}
                      aria-label={`Decrease quantity of ${item.name}`}
                      onClick={() =>
                        void updateItemQty(item.cart_item_id, item.quantity - 1)
                      }
                      className="rounded p-1 text-[#57534E] hover:bg-[#F5EFE6] disabled:opacity-40 cursor-pointer"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-6 text-center text-xs font-semibold tabular-nums">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      disabled={isMutating}
                      aria-label={`Increase quantity of ${item.name}`}
                      onClick={() =>
                        void updateItemQty(item.cart_item_id, item.quantity + 1)
                      }
                      className="rounded p-1 text-[#57534E] hover:bg-[#F5EFE6] disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={isMutating}
                    aria-label={`Remove ${item.name}`}
                    onClick={() => void removeItem(item.cart_item_id)}
                    className="rounded-lg p-1.5 text-[#B91C1C] hover:bg-red-50 disabled:opacity-40 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 border-t border-[#E8DFD1] pt-3 space-y-3">
            <div className="flex items-center justify-between text-sm font-bold text-[#1F2937]">
              <span>Item Subtotal</span>
              <span className="tabular-nums">
                ₹{cart.item_subtotal_inr.toFixed(2)}
              </span>
            </div>

            <Button
              type="button"
              variant="primary"
              className="w-full"
              disabled={isMutating || previewLoading}
              onClick={async () => {
                const res = await requestPreview();
                if (res) onAfterPreview?.();
              }}
            >
              {previewLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating Preview...
                </>
              ) : (
                "Preview Order"
              )}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

export function LiveCartPanel() {
  const { cart } = useCart();
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const itemCount =
    cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;

  return (
    <>
      <aside className="hidden lg:block w-88 xl:w-96 shrink-0">
        <Card className="sticky top-20">
          <CardHeader className="pb-0" />
          <CardContent className="p-5">
            <CartBody />
          </CardContent>
        </Card>
      </aside>

      {itemCount > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-30 border-t border-[#E8DFD1] bg-white px-4 py-3 shadow-[0_-4px_16px_rgba(31,41,55,0.08)] lg:hidden">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#57534E] tabular-nums">
                {itemCount} item{itemCount === 1 ? "" : "s"} ·{" "}
                {cart?.restaurant_name || "Cart"}
              </p>
              <p className="text-sm font-bold text-[#1F2937] tabular-nums">
                ₹{(cart?.item_subtotal_inr ?? 0).toFixed(2)}
              </p>
            </div>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => setMobileSheetOpen(true)}
            >
              View Cart
            </Button>
          </div>
        </div>
      )}

      <Dialog open={mobileSheetOpen} onOpenChange={setMobileSheetOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Shopping Cart</DialogTitle>
            <DialogDescription>
              Review quantities and preview your order.
            </DialogDescription>
          </DialogHeader>
          <CartBody onAfterPreview={() => setMobileSheetOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}
