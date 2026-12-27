"use client";

import React from "react";
import Link from "next/link";
import { Clock, MapPin, Star, Utensils } from "lucide-react";

import { FoodVisual } from "@/components/FoodVisual";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { RestaurantOut } from "@/lib/types";
import { cn } from "@/lib/utils";

interface RestaurantCardProps {
  restaurant: RestaurantOut;
}

export function RestaurantCard({ restaurant }: RestaurantCardProps) {
  const priceSymbol = "₹".repeat(Math.max(1, Math.min(4, restaurant.price_band)));
  const isClosed = !restaurant.is_open || !restaurant.orderable;

  return (
    <Card
      className={cn(
        "flex flex-col justify-between transition-shadow duration-150",
        isClosed
          ? "bg-[#FAF7F2] opacity-80"
          : "hover:shadow-[0_4px_12px_rgba(31,41,55,0.08)]"
      )}
    >
      <CardContent className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <FoodVisual
            name={restaurant.name}
            cuisine={restaurant.cuisine}
            className="h-28 w-full"
          />
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-heading text-lg font-semibold text-[#1F2937] leading-snug">
                {restaurant.name}
              </h3>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-[#57534E]">
                <Utensils className="h-3.5 w-3.5 text-[#F97316]" />
                <span>{restaurant.cuisine}</span>
                <span>·</span>
                <span className="tabular-nums">{priceSymbol}</span>
              </p>
            </div>
            {isClosed ? (
              <Badge variant="danger" className="shrink-0">
                Closed
              </Badge>
            ) : (
              <Badge variant="safe" className="shrink-0">
                Open
              </Badge>
            )}
          </div>

          <p className="mt-2.5 line-clamp-2 text-xs text-[#57534E]">
            {restaurant.description}
          </p>
        </div>

        <div className="space-y-3 pt-2 border-t border-[#E8DFD1]/70">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534E]">
            <span className="inline-flex items-center gap-1 font-semibold text-[#1F2937] tabular-nums">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
              {restaurant.rating.toFixed(1)}
            </span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock className="h-3.5 w-3.5 text-[#F97316]" />
              {restaurant.estimated_eta_minutes} mins
            </span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <MapPin className="h-3.5 w-3.5 text-[#78716C]" />
              {restaurant.distance_km.toFixed(1)} km · {restaurant.city}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#78716C] tabular-nums">
              Hours: {restaurant.open_hours}
            </span>
            {isClosed ? (
              <Button variant="secondary" size="sm" asChild>
                <Link href={`/restaurants/${restaurant.id}`}>
                  View Menu (Closed)
                </Link>
              </Button>
            ) : (
              <Button variant="primary" size="sm" asChild>
                <Link href={`/restaurants/${restaurant.id}`}>View Menu</Link>
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
