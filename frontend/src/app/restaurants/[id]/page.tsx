"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Clock,
  MapPin,
  Star,
  Utensils,
} from "lucide-react";

import { DishCard } from "@/components/DishCard";
import { DishDetailsModal } from "@/components/DishDetailsModal";
import { LiveCartPanel } from "@/components/LiveCartPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ApiError, apiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { useCart } from "@/lib/cart-context";
import {
  DIET_OPTIONS,
  type DietType,
  type DishOut,
  type RestaurantMenuResponse,
} from "@/lib/types";

export default function RestaurantDetailPage() {
  const params = useParams<{ id: string }>();
  const restaurantId = params.id;
  const { token } = useAuth();
  const { addItem } = useCart();

  const [diet, setDiet] = useState<DietType | "">("");
  const [maxSpice, setMaxSpice] = useState<string>("");
  const [safeOnly, setSafeOnly] = useState(false);

  const [menuData, setMenuData] = useState<RestaurantMenuResponse | null>(null);
  const [selectedDish, setSelectedDish] = useState<DishOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadMenu = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getRestaurantMenu(token, restaurantId, {
        diet: diet || undefined,
        max_spice_level: maxSpice !== "" ? Number(maxSpice) : undefined,
        safe_only: safeOnly,
      });
      setMenuData(res);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to load restaurant menu."
      );
    } finally {
      setLoading(false);
    }
  }, [token, restaurantId, diet, maxSpice, safeOnly]);

  useEffect(() => {
    void loadMenu();
  }, [loadMenu]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-4">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/restaurants">
            <ArrowLeft className="h-4 w-4" />
            Back to Restaurants
          </Link>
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
          <Button variant="secondary" size="sm" onClick={() => void loadMenu()}>
            Retry
          </Button>
        </div>
      )}

      {loading && !menuData ? (
        <div className="space-y-4">
          <Card className="h-40 animate-pulse bg-white/70" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Card key={idx} className="h-48 animate-pulse bg-white/70" />
            ))}
          </div>
        </div>
      ) : menuData ? (
        <>
          <Card className="mb-6">
            <CardContent className="p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-heading text-2xl font-bold text-[#1F2937]">
                      {menuData.restaurant.name}
                    </h1>
                    {menuData.restaurant.is_open ? (
                      <Badge variant="safe">Open</Badge>
                    ) : (
                      <Badge variant="danger">Closed</Badge>
                    )}
                  </div>
                  <p className="mt-1 flex flex-wrap items-center gap-3 text-sm text-[#57534E]">
                    <span className="inline-flex items-center gap-1">
                      <Utensils className="h-4 w-4 text-[#F97316]" />
                      {menuData.restaurant.cuisine}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
                      {menuData.restaurant.rating.toFixed(1)}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="h-4 w-4 text-[#F97316]" />
                      {menuData.restaurant.estimated_eta_minutes} mins
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <MapPin className="h-4 w-4 text-[#78716C]" />
                      {menuData.restaurant.distance_km.toFixed(1)} km ·{" "}
                      {menuData.restaurant.city}
                    </span>
                  </p>
                </div>

                <span className="text-xs font-medium text-[#78716C] tabular-nums">
                  Hours: {menuData.restaurant.open_hours}
                </span>
              </div>

              <div className="rounded-xl border border-[#E8DFD1] bg-[#FBF8F3] p-3">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-[#78716C] block mb-0.5">
                  Restaurant Info
                </span>
                <p className="text-xs text-[#57534E]">
                  {menuData.restaurant.description}
                </p>
              </div>

              {!menuData.restaurant.is_open && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-200 bg-[#FEE2E2] p-3.5 text-sm font-medium text-[#B91C1C]"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    This restaurant is currently closed and not accepting
                    orders. Menu items are shown read-only.
                  </span>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="mb-6">
            <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <select
                  aria-label="Filter menu by diet"
                  value={diet}
                  onChange={(e) => setDiet(e.target.value as DietType | "")}
                  className="h-10 rounded-xl border border-[#E8DFD1] bg-white px-3 text-xs text-[#1F2937]"
                >
                  <option value="">Profile / All Diets</option>
                  {DIET_OPTIONS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by max spice level"
                  value={maxSpice}
                  onChange={(e) => setMaxSpice(e.target.value)}
                  className="h-10 rounded-xl border border-[#E8DFD1] bg-white px-3 text-xs text-[#1F2937]"
                >
                  <option value="">Any Spice Level</option>
                  <option value="0">No Spice (0)</option>
                  <option value="2">Mild (≤ 2)</option>
                  <option value="3">Medium (≤ 3)</option>
                  <option value="5">All (≤ 5)</option>
                </select>

                <label className="flex items-center gap-2 text-xs font-medium text-[#1F2937] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={safeOnly}
                    onChange={(e) => setSafeOnly(e.target.checked)}
                    className="h-4 w-4 accent-[#F97316]"
                  />
                  Safe dishes only
                </label>
              </div>

              <span className="text-xs font-medium text-[#57534E] tabular-nums">
                {menuData.total_dishes} dishes
              </span>
            </CardContent>
          </Card>

          <div className="flex flex-col lg:flex-row gap-6 items-start">
            <div className="flex-1 min-w-0 w-full">
              {menuData.dishes.length === 0 ? (
                <Card>
                  <CardContent className="p-8 text-center text-sm text-[#57534E]">
                    No dishes match the selected filters.
                  </CardContent>
                </Card>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {menuData.dishes.map((dish) => (
                    <DishCard
                      key={dish.id}
                      dish={dish}
                      restaurantIsOpen={menuData.restaurant.is_open}
                      onSelectDetails={setSelectedDish}
                      onAddToCart={(d) =>
                        void addItem(menuData.restaurant.id, d.id, 1, d.name)
                      }
                    />
                  ))}
                </div>
              )}
            </div>

            <LiveCartPanel />
          </div>

          <DishDetailsModal
            dish={selectedDish}
            restaurantIsOpen={menuData.restaurant.is_open}
            onClose={() => setSelectedDish(null)}
            onAddToCart={(d, qty) =>
              void addItem(menuData.restaurant.id, d.id, qty, d.name)
            }
          />
        </>
      ) : null}
    </div>
  );
}
