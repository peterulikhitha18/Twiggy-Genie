"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { ApiError, apiClient } from "./api-client";
import { useAuth } from "./auth-context";
import type { CartOut, OrderPreviewOut } from "./types";

export interface CartConflictPrompt {
  restaurant_id: string;
  dish_id: string;
  dish_name?: string;
  quantity: number;
  current_restaurant_name: string | null;
}

interface CartContextValue {
  cart: CartOut | null;
  isLoading: boolean;
  isMutating: boolean;
  error: string | null;
  clearError: () => void;
  conflictPrompt: CartConflictPrompt | null;
  confirmReplaceCart: () => Promise<void>;
  cancelReplaceCart: () => void;
  refreshCart: () => Promise<void>;
  addItem: (
    restaurantId: string,
    dishId: string,
    quantity?: number,
    dishName?: string,
    replaceCart?: boolean
  ) => Promise<boolean>;
  updateItemQty: (cartItemId: string, quantity: number) => Promise<void>;
  removeItem: (cartItemId: string) => Promise<void>;
  clearAll: () => Promise<void>;
  preview: OrderPreviewOut | null;
  previewLoading: boolean;
  previewError: string | null;
  previewModalOpen: boolean;
  setPreviewModalOpen: (open: boolean) => void;
  requestPreview: (deliveryAddressId?: string | null) => Promise<OrderPreviewOut | null>;
  setExternalPreview: (preview: OrderPreviewOut | null) => void;
  clearPreview: () => void;
}

const CartContext = createContext<CartContextValue | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { user, token } = useAuth();
  const [cart, setCart] = useState<CartOut | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflictPrompt, setConflictPrompt] =
    useState<CartConflictPrompt | null>(null);

  const [preview, setPreview] = useState<OrderPreviewOut | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);

  const refreshCart = useCallback(async () => {
    if (!token || !user) {
      setCart(null);
      return;
    }
    setIsLoading(true);
    try {
      const data = await apiClient.getCart(token);
      setCart(data);
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to load shopping cart."
      );
    } finally {
      setIsLoading(false);
    }
  }, [token, user]);

  useEffect(() => {
    if (token && user) {
      void refreshCart();
    } else {
      setCart(null);
      setPreview(null);
      setConflictPrompt(null);
    }
  }, [token, user, refreshCart]);

  const addItem = useCallback(
    async (
      restaurantId: string,
      dishId: string,
      quantity = 1,
      dishName?: string,
      replaceCart = false
    ): Promise<boolean> => {
      if (!token) {
        setError("Please log in to add items to your cart.");
        return false;
      }
      setIsMutating(true);
      setError(null);
      try {
        const updated = await apiClient.addToCart(token, {
          restaurant_id: restaurantId,
          dish_id: dishId,
          quantity,
          replace_cart: replaceCart,
        });
        setCart(updated);
        setPreview(null);
        return true;
      } catch (err) {
        if (
          err instanceof ApiError &&
          err.errorCode === "CART_RESTAURANT_CONFLICT"
        ) {
          setConflictPrompt({
            restaurant_id: restaurantId,
            dish_id: dishId,
            dish_name: dishName,
            quantity,
            current_restaurant_name: cart?.restaurant_name ?? null,
          });
          return false;
        }
        setError(
          err instanceof ApiError ? err.message : "Failed to add item to cart."
        );
        return false;
      } finally {
        setIsMutating(false);
      }
    },
    [token, cart?.restaurant_name]
  );

  const confirmReplaceCart = useCallback(async () => {
    if (!conflictPrompt) return;
    const pending = conflictPrompt;
    setConflictPrompt(null);
    await addItem(
      pending.restaurant_id,
      pending.dish_id,
      pending.quantity,
      pending.dish_name,
      true
    );
  }, [conflictPrompt, addItem]);

  const cancelReplaceCart = useCallback(() => {
    setConflictPrompt(null);
  }, []);

  const updateItemQty = useCallback(
    async (cartItemId: string, quantity: number) => {
      if (!token) return;
      setIsMutating(true);
      setError(null);
      try {
        const updated = await apiClient.updateCartItem(
          token,
          cartItemId,
          quantity
        );
        setCart(updated);
        setPreview(null);
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : "Failed to update quantity."
        );
      } finally {
        setIsMutating(false);
      }
    },
    [token]
  );

  const removeItem = useCallback(
    async (cartItemId: string) => {
      if (!token) return;
      setIsMutating(true);
      setError(null);
      try {
        const updated = await apiClient.removeCartItem(token, cartItemId);
        setCart(updated);
        setPreview(null);
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : "Failed to remove item."
        );
      } finally {
        setIsMutating(false);
      }
    },
    [token]
  );

  const clearAll = useCallback(async () => {
    if (!token) return;
    setIsMutating(true);
    setError(null);
    try {
      const updated = await apiClient.clearCart(token);
      setCart(updated);
      setPreview(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to clear cart.");
    } finally {
      setIsMutating(false);
    }
  }, [token]);

  const requestPreview = useCallback(
    async (deliveryAddressId?: string | null) => {
      if (!token) {
        setPreviewError("Please log in first.");
        return null;
      }
      setPreviewLoading(true);
      setPreviewError(null);
      try {
        const data = await apiClient.previewOrder(token, deliveryAddressId);
        setPreview(data);
        setPreviewModalOpen(true);
        return data;
      } catch (err) {
        const msg =
          err instanceof ApiError
            ? err.message
            : "Failed to generate order preview.";
        setPreviewError(msg);
        setError(msg);
        return null;
      } finally {
        setPreviewLoading(false);
      }
    },
    [token]
  );

  const setExternalPreview = useCallback((next: OrderPreviewOut | null) => {
    setPreview(next);
    if (next) {
      setPreviewError(null);
      setPreviewModalOpen(true);
    }
  }, []);

  const clearPreview = useCallback(() => {
    setPreview(null);
    setPreviewError(null);
    setPreviewModalOpen(false);
  }, []);

  const value = useMemo<CartContextValue>(
    () => ({
      cart,
      isLoading,
      isMutating,
      error,
      clearError: () => setError(null),
      conflictPrompt,
      confirmReplaceCart,
      cancelReplaceCart,
      refreshCart,
      addItem,
      updateItemQty,
      removeItem,
      clearAll,
      preview,
      previewLoading,
      previewError,
      previewModalOpen,
      setPreviewModalOpen,
      requestPreview,
      setExternalPreview,
      clearPreview,
    }),
    [
      cart,
      isLoading,
      isMutating,
      error,
      conflictPrompt,
      confirmReplaceCart,
      cancelReplaceCart,
      refreshCart,
      addItem,
      updateItemQty,
      removeItem,
      clearAll,
      preview,
      previewLoading,
      previewError,
      previewModalOpen,
      requestPreview,
      setExternalPreview,
      clearPreview,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return ctx;
}
