"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Clock,
  Flame,
  Leaf,
  Minus,
  Plus,
  ShieldAlert,
  Star,
} from "lucide-react";

import { SafetyBadge, VegIndicator } from "@/components/DishCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { DishOut } from "@/lib/types";

interface DishDetailsModalProps {
  dish: DishOut | null;
  restaurantIsOpen: boolean;
  onClose: () => void;
  onAddToCart?: (dish: DishOut, quantity: number) => void;
}

export function DishDetailsModal({
  dish,
  restaurantIsOpen,
  onClose,
  onAddToCart,
}: DishDetailsModalProps) {
  const [quantity, setQuantity] = useState(1);

  if (!dish) return null;

  const blocked =
    !restaurantIsOpen || !dish.is_available || dish.safety_status === "BLOCK";

  return (
    <Dialog open={Boolean(dish)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-1.5 mb-2">
            <VegIndicator vegType={dish.veg_type} />
            {dish.jain_friendly && (
              <Badge variant="safe">
                <Leaf className="h-3 w-3" />
                Jain-Friendly
              </Badge>
            )}
            <SafetyBadge status={dish.safety_status} />
          </div>
          <DialogTitle className="text-xl">{dish.name}</DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-3 pt-1 text-xs">
            <span className="font-semibold text-[#1F2937] tabular-nums">
              ₹{dish.price_inr.toFixed(2)}
            </span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock className="h-3.5 w-3.5" />
              {dish.prep_minutes} mins prep
            </span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
              {dish.rating.toFixed(1)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Flame className="h-3.5 w-3.5 text-[#F97316]" />
              {dish.spice_level === 0
                ? "No Spice (0/5)"
                : `Spice ${dish.spice_level}/5`}
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <div className="rounded-xl border border-[#E8DFD1] bg-[#FBF8F3] p-3.5 space-y-2">
            <h5 className="text-xs font-semibold uppercase tracking-wide text-[#57534E]">
              Allergen &amp; Dietary Safety
            </h5>
            {dish.allergens.length > 0 ? (
              <p className="text-xs text-[#1F2937]">
                Declared allergens:{" "}
                <span className="font-semibold capitalize">
                  {dish.allergens.join(", ")}
                </span>
              </p>
            ) : (
              <p className="text-xs text-[#57534E]">
                No allergens listed in source record.
              </p>
            )}

            {!dish.allergen_data_verified && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-[#FEF3C7] p-2.5 text-xs text-[#B45309]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Allergen information is unverified by the restaurant. Treat as
                  unknown when avoiding strict allergens.
                </span>
              </div>
            )}

            {dish.safety_reason && (
              <div
                className={
                  dish.safety_status === "BLOCK"
                    ? "flex items-start gap-2 rounded-lg border border-red-200 bg-[#FEE2E2] p-2.5 text-xs text-[#B91C1C]"
                    : "flex items-start gap-2 rounded-lg border border-amber-200 bg-[#FEF3C7] p-2.5 text-xs text-[#B45309]"
                }
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{dish.safety_reason}</span>
              </div>
            )}
          </div>

          {!restaurantIsOpen && (
            <div className="rounded-xl border border-red-200 bg-[#FEE2E2] p-3 text-xs font-medium text-[#B91C1C]">
              This restaurant is currently closed and not accepting orders.
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-2 rounded-xl border border-[#E8DFD1] bg-white px-2 py-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label="Decrease quantity"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={blocked}
              >
                <Minus className="h-3.5 w-3.5" />
              </Button>
              <span className="w-6 text-center text-sm font-semibold tabular-nums">
                {quantity}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label="Increase quantity"
                onClick={() => setQuantity((q) => Math.min(100, q + 1))}
                disabled={blocked}
              >
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </div>

            <Button
              type="button"
              variant="primary"
              className="flex-1"
              disabled={blocked || !onAddToCart}
              onClick={() => {
                onAddToCart?.(dish, quantity);
                onClose();
              }}
            >
              Add {quantity} · ₹{(dish.price_inr * quantity).toFixed(0)}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
