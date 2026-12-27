"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, Search, SlidersHorizontal, Store } from "lucide-react";

import { RestaurantCard } from "@/components/RestaurantCard";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ApiError, apiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import {
  DIET_OPTIONS,
  OFFICIAL_CITIES,
  type DietType,
  type RestaurantOut,
} from "@/lib/types";

export default function RestaurantsPage() {
  const { user, token, isLoading: authLoading } = useAuth();

  const [city, setCity] = useState<string>("");
  const [query, setQuery] = useState("");
  const [cuisine, setCuisine] = useState("");
  const [diet, setDiet] = useState<DietType | "">("");
  const [priceBand, setPriceBand] = useState<string>("");
  const [onlyOpen, setOnlyOpen] = useState(true);
  const [initializedFromUser, setInitializedFromUser] = useState(false);

  const [restaurants, setRestaurants] = useState<RestaurantOut[]>([]);
  const [totalMatches, setTotalMatches] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !initializedFromUser) {
      if (user?.city) {
        setCity(user.city);
      }
      setInitializedFromUser(true);
    }
  }, [authLoading, user, initializedFromUser]);

  const fetchRestaurants = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.searchRestaurants(token, {
        city: city || undefined,
        query: query.trim() || undefined,
        cuisine: cuisine.trim() || undefined,
        diet: diet || undefined,
        price_band: priceBand ? Number(priceBand) : undefined,
        only_open: onlyOpen,
        limit: 60,
      });
      setRestaurants(res.restaurants);
      setTotalMatches(res.total_matches);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to load restaurants from backend."
      );
    } finally {
      setLoading(false);
    }
  }, [token, city, query, cuisine, diet, priceBand, onlyOpen]);

  useEffect(() => {
    if (initializedFromUser) {
      void fetchRestaurants();
    }
  }, [initializedFromUser, fetchRestaurants]);

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void fetchRestaurants();
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#1F2937]">
            Discover Restaurants
          </h1>
          <p className="mt-1 text-sm text-[#57534E]">
            Live catalog with distance-based ETA and open-status checks.
          </p>
        </div>
        {!loading && !error && (
          <span className="text-xs font-medium text-[#57534E] tabular-nums">
            Showing {restaurants.length} of {totalMatches} matches
          </span>
        )}
      </div>

      <Card className="mb-6">
        <CardContent className="p-4 sm:p-5">
          <form onSubmit={handleFilterSubmit} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="relative lg:col-span-2">
                <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#78716C]" />
                <Input
                  aria-label="Search restaurants"
                  placeholder="Search by restaurant or keyword..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="pl-10"
                />
              </div>

              <select
                aria-label="Filter by city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="flex h-11 w-full rounded-xl border border-[#E8DFD1] bg-white px-3 text-sm text-[#1F2937] focus:border-[#F97316] focus:outline-none focus:ring-2 focus:ring-orange-500/25"
              >
                <option value="">All Cities</option>
                {OFFICIAL_CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <Input
                aria-label="Filter by cuisine"
                placeholder="Cuisine (e.g. South Indian)"
                value={cuisine}
                onChange={(e) => setCuisine(e.target.value)}
              />

              <select
                aria-label="Filter by diet"
                value={diet}
                onChange={(e) => setDiet(e.target.value as DietType | "")}
                className="flex h-11 w-full rounded-xl border border-[#E8DFD1] bg-white px-3 text-sm text-[#1F2937] focus:border-[#F97316] focus:outline-none focus:ring-2 focus:ring-orange-500/25"
              >
                <option value="">All Diets</option>
                {DIET_OPTIONS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2 text-xs text-[#57534E]">
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>Price Band:</span>
                  <select
                    aria-label="Filter by price band"
                    value={priceBand}
                    onChange={(e) => setPriceBand(e.target.value)}
                    className="h-9 rounded-lg border border-[#E8DFD1] bg-white px-2.5 text-xs text-[#1F2937]"
                  >
                    <option value="">Any</option>
                    <option value="1">₹ (Budget)</option>
                    <option value="2">₹₹ (Moderate)</option>
                    <option value="3">₹₹₹ (Premium)</option>
                  </select>
                </div>

                <label className="flex items-center gap-2 text-xs font-medium text-[#1F2937] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyOpen}
                    onChange={(e) => setOnlyOpen(e.target.checked)}
                    className="h-4 w-4 accent-[#F97316]"
                  />
                  Open restaurants only
                </label>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setQuery("");
                    setCuisine("");
                    setDiet("");
                    setPriceBand("");
                    setOnlyOpen(true);
                  }}
                >
                  Reset
                </Button>
                <Button type="submit" variant="primary" size="sm">
                  Apply Filters
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      {error && (
        <div
          role="alert"
          className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-[#FEE2E2] p-4 text-sm text-[#B91C1C]"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void fetchRestaurants()}>
            Retry
          </Button>
        </div>
      )}

      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Card key={idx} className="h-52 animate-pulse bg-white/70" />
          ))}
        </div>
      ) : restaurants.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center space-y-3">
            <Store className="mx-auto h-8 w-8 text-[#78716C]" />
            <h2 className="font-heading text-lg font-semibold text-[#1F2937]">
              No restaurants match your filters
            </h2>
            <p className="text-sm text-[#57534E]">
              Try clearing cuisine/price filters or unchecking “Open restaurants
              only”.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {restaurants.map((rest) => (
            <RestaurantCard key={rest.id} restaurant={rest} />
          ))}
        </div>
      )}
    </div>
  );
}
