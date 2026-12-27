"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Loader2, Receipt } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ApiError, apiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import type { OrderOut } from "@/lib/types";

function statusVariant(status: string) {
  if (status === "DELIVERED") return "safe" as const;
  if (status === "CANCELLED") return "danger" as const;
  return "info" as const;
}

export default function OrdersPage() {
  const { user, token, isLoading: authLoading } = useAuth();
  const router = useRouter();

  const [orders, setOrders] = useState<OrderOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login");
    }
  }, [authLoading, user, router]);

  const loadOrders = useCallback(async (authToken: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.listOrders(authToken);
      setOrders(data);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to load order history."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token && user) {
      void loadOrders(token);
    }
  }, [token, user, loadOrders]);

  if (authLoading || !user) {
    return (
      <div className="mx-auto flex max-w-7xl items-center justify-center px-4 py-20">
        <Loader2 className="h-6 w-6 animate-spin text-[#F97316]" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#1F2937]">
            Order History
          </h1>
          <p className="mt-1 text-sm text-[#57534E]">
            Track active orders and review past receipts.
          </p>
        </div>
        <Button variant="secondary" size="sm" asChild>
          <Link href="/restaurants">Browse Restaurants</Link>
        </Button>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-[#FEE2E2] p-4 text-sm text-[#B91C1C]"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          {token && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void loadOrders(token)}
            >
              Retry
            </Button>
          )}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <Card key={idx} className="h-28 animate-pulse bg-white/70" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center space-y-3">
            <Receipt className="mx-auto h-8 w-8 text-[#78716C]" />
            <h2 className="font-heading text-lg font-semibold text-[#1F2937]">
              No orders yet
            </h2>
            <p className="text-sm text-[#57534E]">
              Explore restaurants or chat with Genie to place your first order.
            </p>
            <Button variant="primary" size="sm" asChild>
              <Link href="/restaurants">Explore Restaurants</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => (
            <Card key={order.order_id} className="hover:shadow-sm transition-shadow">
              <CardContent className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-medium text-[#78716C]">
                      #{order.order_id.slice(0, 8)}
                    </span>
                    <Badge variant={statusVariant(order.status)}>
                      {order.status}
                    </Badge>
                    <span className="text-xs text-[#57534E]">
                      Restaurant {order.restaurant_id}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-[#1F2937]">
                    {order.items.length} item{order.items.length === 1 ? "" : "s"} ·{" "}
                    <span className="font-bold tabular-nums">
                      ₹{order.grand_total_inr.toFixed(2)}
                    </span>
                  </p>
                  <p className="text-xs text-[#78716C] tabular-nums">
                    Placed {new Date(order.placed_at).toLocaleString()}
                  </p>
                </div>

                <Button variant="primary" size="sm" asChild>
                  <Link href={`/orders/${order.order_id}`}>
                    Track Order
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
