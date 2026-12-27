"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

import { HighValueReconfirmModal } from "@/components/HighValueReconfirmModal";
import { OrderConfirmationModal } from "@/components/OrderConfirmationModal";
import { OrderPreviewModal } from "@/components/OrderPreviewModal";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ApiError, apiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { useCart } from "@/lib/cart-context";

const STALE_OR_EXPIRED_CODES = new Set([
  "STALE_PREVIEW",
  "EXPIRED_CONFIRMATION_ID",
  "CONFIRMATION_ID_ALREADY_USED",
]);

export function CheckoutModals() {
  const { token } = useAuth();
  const router = useRouter();
  const {
    conflictPrompt,
    confirmReplaceCart,
    cancelReplaceCart,
    isMutating,
    preview,
    previewLoading,
    previewModalOpen,
    setPreviewModalOpen,
    requestPreview,
    refreshCart,
    clearPreview,
  } = useCart();

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [highValueOpen, setHighValueOpen] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [staleOrExpiredMsg, setStaleOrExpiredMsg] = useState<string | null>(
    null
  );

  const handleRefreshPreview = async () => {
    setStaleOrExpiredMsg(null);
    setCheckoutError(null);
    await requestPreview();
  };

  const handleProceedFromPreview = () => {
    setStaleOrExpiredMsg(null);
    setCheckoutError(null);
    setPreviewModalOpen(false);
    setConfirmOpen(true);
  };

  const handleOrderError = (err: unknown) => {
    if (err instanceof ApiError) {
      if (STALE_OR_EXPIRED_CODES.has(err.errorCode)) {
        setConfirmOpen(false);
        setHighValueOpen(false);
        setStaleOrExpiredMsg(err.message);
        setPreviewModalOpen(true);
        return;
      }
      setCheckoutError(err.message);
      return;
    }
    setCheckoutError("Failed to place order. Please try again.");
  };

  const handleConfirmPlaceOrder = async () => {
    if (!token || !preview || placingOrder) return;

    if (preview.requires_high_value_reconfirmation) {
      setCheckoutError(null);
      setConfirmOpen(false);
      setHighValueOpen(true);
      return;
    }

    setPlacingOrder(true);
    setCheckoutError(null);
    try {
      const order = await apiClient.placeOrder(
        token,
        preview.confirmation_id,
        preview.confirmation_id
      );
      setConfirmOpen(false);
      clearPreview();
      await refreshCart();
      router.push(`/orders/${order.order_id}`);
    } catch (err) {
      handleOrderError(err);
    } finally {
      setPlacingOrder(false);
    }
  };

  const handleHighValueConfirm = async (grandTotalPaise: number) => {
    if (!token || !preview || placingOrder) return;
    setPlacingOrder(true);
    setCheckoutError(null);
    try {
      await apiClient.confirmHighValuePreview(
        token,
        preview.confirmation_id,
        grandTotalPaise
      );
      const order = await apiClient.placeOrder(
        token,
        preview.confirmation_id,
        preview.confirmation_id
      );
      setHighValueOpen(false);
      clearPreview();
      await refreshCart();
      router.push(`/orders/${order.order_id}`);
    } catch (err) {
      handleOrderError(err);
    } finally {
      setPlacingOrder(false);
    }
  };

  return (
    <>
      <Dialog
        open={Boolean(conflictPrompt)}
        onOpenChange={(open) => !open && cancelReplaceCart()}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Replace existing cart?</DialogTitle>
            <DialogDescription>
              Your cart currently has items from{" "}
              <strong className="text-[#1F2937]">
                {conflictPrompt?.current_restaurant_name || "another restaurant"}
              </strong>
              . Adding {conflictPrompt?.dish_name || "this dish"} will clear
              your current cart.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              disabled={isMutating}
              onClick={cancelReplaceCart}
            >
              Keep Current Cart
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={isMutating}
              onClick={() => void confirmReplaceCart()}
            >
              {isMutating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Replace Cart"
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <OrderPreviewModal
        open={previewModalOpen}
        preview={preview}
        loading={previewLoading}
        staleOrExpiredError={staleOrExpiredMsg}
        onClose={() => {
          setStaleOrExpiredMsg(null);
          setPreviewModalOpen(false);
        }}
        onRefreshPreview={handleRefreshPreview}
        onProceedToConfirm={handleProceedFromPreview}
      />

      <OrderConfirmationModal
        open={confirmOpen}
        preview={preview}
        submitting={placingOrder}
        error={checkoutError}
        onClose={() => setConfirmOpen(false)}
        onConfirmPlaceOrder={handleConfirmPlaceOrder}
      />

      <HighValueReconfirmModal
        open={highValueOpen}
        preview={preview}
        submitting={placingOrder}
        error={checkoutError}
        onClose={() => setHighValueOpen(false)}
        onConfirmHighValue={handleHighValueConfirm}
      />
    </>
  );
}
