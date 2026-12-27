"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, Loader2, MapPin } from "lucide-react";

import { OrderTrackerTimeline } from "@/components/OrderTrackerTimeline";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiError, apiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import type { OrderOut } from "@/lib/types";

const ACTIVE_STATUSES = new Set([
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
]);

export default function OrderDetailPage() {
  const params = useParams<{ id: string }>();
  const orderId = params.id;
  const { user, token, isLoading: authLoading } = useAuth();
  const router = useRouter();

  const [order, setOrder] = useState<OrderOut | null>(null);
  const [restaurantName, setRestaurantName] = useState<string | undefined>(
    undefined
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login");
    }
  }, [authLoading, user, router]);

  const fetchOrder = useCallback(
    async (authToken: string, silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const data = await apiClient.getOrder(authToken, orderId);
        setOrder(data);
        if (data.restaurant_id) {
          apiClient
            .getRestaurantMenu(authToken, data.restaurant_id)
            .then((menu) => setRestaurantName(menu.restaurant.name))
            .catch(() => {});
        }
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : "Failed to load order."
        );
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [orderId]
  );

  useEffect(() => {
    if (token && user) {
      void fetchOrder(token, false);
    }
  }, [token, user, fetchOrder]);

  useEffect(() => {
    if (!token || !order || !ACTIVE_STATUSES.has(order.status)) {
      return;
    }
    const timer = window.setInterval(() => {
      void fetchOrder(token, true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [token, order, fetchOrder]);

  const handleCancelOrder = async (reason: string) => {
    if (!token) return;
    setCancelling(true);
    setCancelError(null);
    try {
      const updated = await apiClient.cancelOrder(token, orderId, reason);
      setOrder(updated);
    } catch (err) {
      setCancelError(
        err instanceof ApiError ? err.message : "Unable to cancel order."
      );
    } finally {
      setCancelling(false);
    }
  };

  if (authLoading || !user) {
    return (
      <div className="mx-auto flex max-w-7xl items-center justify-center px-4 py-20">
        <Loader2 className="h-6 w-6 animate-spin text-[#F97316]" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/orders">
            <ArrowLeft className="h-4 w-4" />
            All Orders
          </Link>
        </Button>
        {order && (
          <span className="font-mono text-xs text-[#78716C]">
            Order ID: {order.order_id}
          </span>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-[#FEE2E2] p-4 text-sm text-[#B91C1C]"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          {token && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void fetchOrder(token, false)}
            >
              Retry
            </Button>
          )}
        </div>
      )}

      {loading && !order ? (
        <Card className="h-56 animate-pulse bg-white/70" />
      ) : order ? (
        <>
          <OrderTrackerTimeline
            order={order}
            restaurantName={restaurantName}
            cancelling={cancelling}
            cancelError={cancelError}
            onCancelOrder={handleCancelOrder}
          />

          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Order Receipt</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="divide-y divide-[#E8DFD1]">
                  {order.items.map((item) => (
                    <div
                      key={item.order_item_id}
                      className="flex items-center justify-between py-2"
                    >
                      <span>
                        {item.quantity}x {item.dish_name_snapshot}
                      </span>
                      <span className="font-medium tabular-nums">
                        ₹{(item.line_total_paise / 100).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between border-t border-[#E8DFD1] pt-3 font-bold text-[#1F2937]">
                  <span>Grand Total</span>
                  <span className="tabular-nums">
                    ₹{order.grand_total_inr.toFixed(2)}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Delivery &amp; Status Log</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="rounded-xl border border-[#E8DFD1] bg-[#FBF8F3] p-3">
                  <div className="flex items-center gap-1.5 font-semibold text-[#1F2937]">
                    <MapPin className="h-3.5 w-3.5 text-[#F97316]" />
                    <span>
                      {String(order.delivery_address_snapshot.label || "Delivery Address")}
                    </span>
                  </div>
                  <p className="mt-1 text-[#57534E]">
                    {String(order.delivery_address_snapshot.address_line || "")},{" "}
                    {String(order.delivery_address_snapshot.city || "")}
                  </p>
                </div>

                <div className="space-y-2">
                  <h4 className="font-semibold text-[#1F2937]">History</h4>
                  {order.status_history.map((h) => (
                    <div
                      key={h.history_id}
                      className="flex items-start justify-between gap-2 rounded-lg border border-[#E8DFD1] bg-white px-3 py-2"
                    >
                      <div>
                        <span className="font-semibold text-[#1F2937]">
                          {h.status}
                        </span>
                        {h.note && (
                          <p className="text-[#57534E]">{h.note}</p>
                        )}
                      </div>
                      <span className="text-[11px] text-[#78716C] tabular-nums shrink-0">
                        {new Date(h.changed_at).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      ) : !error ? (
        <Card>
          <CardContent className="p-8 text-center space-y-3">
            <h2 className="font-heading text-lg font-semibold text-[#1F2937]">
              Order not found
            </h2>
            <p className="text-sm text-[#57534E]">
              This order may not exist or does not belong to your account.
            </p>
            <Button variant="primary" size="sm" asChild>
              <Link href="/orders">Back to Orders</Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
