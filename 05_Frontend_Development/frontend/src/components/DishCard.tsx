"use client";

import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Flame,
  Info,
  Leaf,
  Plus,
  ShieldAlert,
} from "lucide-react";

import { FoodVisual } from "@/components/FoodVisual";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { DishOut } from "@/lib/types";
import { cn } from "@/lib/utils";

interface DishCardProps {
  dish: DishOut;
  restaurantIsOpen: boolean;
  onSelectDetails: (dish: DishOut) => void;
  onAddToCart?: (dish: DishOut) => void;
}

export function VegIndicator({ vegType }: { vegType: string }) {
  const normalized = vegType.toLowerCase();
  if (normalized === "veg") {
    return (
      <Badge variant="safe" title="Vegetarian">
        Veg
      </Badge>
    );
  }
  if (normalized === "egg" || normalized === "eggetarian") {
    return (
      <Badge variant="info" title="Contains Egg">
        Egg
      </Badge>
    );
  }
  return (
    <Badge variant="danger" title="Non-Vegetarian">
      Non-Veg
    </Badge>
  );
}

export function SafetyBadge({ status }: { status: DishOut["safety_status"] }) {
  if (status === "PASS") {
    return (
      <Badge variant="safe">
        <CheckCircle2 className="h-3 w-3" />
        PASS
      </Badge>
    );
  }
  if (status === "WARN") {
    return (
      <Badge variant="warn">
        <AlertTriangle className="h-3 w-3" />
        WARN
      </Badge>
    );
  }
  return (
    <Badge variant="danger">
      <ShieldAlert className="h-3 w-3" />
      BLOCK
    </Badge>
  );
}

export function DishCard({
  dish,
  restaurantIsOpen,
  onSelectDetails,
  onAddToCart,
}: DishCardProps) {
  const blocked =
    !restaurantIsOpen || !dish.is_available || dish.safety_status === "BLOCK";

  return (
    <Card
      className={cn(
        "flex flex-col justify-between transition-shadow duration-150",
        blocked ? "bg-[#FAF7F2] opacity-85" : "hover:shadow-sm"
      )}
    >
      <CardContent className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-2.5">
          <FoodVisual name={dish.name} className="h-24 w-full" />
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <VegIndicator vegType={dish.veg_type} />
              {dish.jain_friendly && (
                <Badge variant="safe">
                  <Leaf className="h-3 w-3" />
                  Jain
                </Badge>
              )}
              <SafetyBadge status={dish.safety_status} />
            </div>
            <span className="font-heading text-base font-bold text-[#1F2937] tabular-nums shrink-0">
              ₹{dish.price_inr.toFixed(0)}
            </span>
          </div>

          <div>
            <h4 className="font-heading text-base font-semibold text-[#1F2937]">
              {dish.name}
            </h4>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#57534E]">
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Clock className="h-3.5 w-3.5 text-[#78716C]" />
                {dish.prep_minutes} mins prep
              </span>
              <span className="inline-flex items-center gap-1">
                <Flame className="h-3.5 w-3.5 text-[#F97316]" />
                {dish.spice_level === 0
                  ? "No Spice"
                  : `Spice ${dish.spice_level}/5`}
              </span>
              {!dish.is_available && (
                <span className="font-semibold text-[#B91C1C]">Unavailable</span>
              )}
            </div>
          </div>

          {!dish.allergen_data_verified && (
            <div className="flex items-start gap-1.5 rounded-xl border border-amber-200 bg-[#FEF3C7] px-2.5 py-2 text-xs text-[#B45309]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>Allergen information is unverified by the restaurant.</span>
            </div>
          )}

          {dish.allergens.length > 0 && (
            <p className="text-xs text-[#57534E]">
              Contains:{" "}
              <span className="font-medium capitalize text-[#1F2937]">
                {dish.allergens.join(", ")}
              </span>
            </p>
          )}

          {dish.safety_status === "BLOCK" && dish.safety_reason && (
            <p className="rounded-xl border border-red-200 bg-[#FEE2E2] px-2.5 py-1.5 text-xs text-[#B91C1C]">
              {dish.safety_reason}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E8DFD1]/70">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onSelectDetails(dish)}
          >
            <Info className="h-3.5 w-3.5" />
            Details
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={blocked || !onAddToCart}
            title={
              !restaurantIsOpen
                ? "Restaurant is closed"
                : dish.safety_status === "BLOCK"
                  ? dish.safety_reason || "Blocked by safety rules"
                  : !dish.is_available
                    ? "Dish unavailable"
                    : !onAddToCart
                      ? "Cart ordering will be enabled in Task 3"
                      : "Add to Cart"
            }
            onClick={() => onAddToCart?.(dish)}
          >
            <Plus className="h-3.5 w-3.5" />
            Add to Cart
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
