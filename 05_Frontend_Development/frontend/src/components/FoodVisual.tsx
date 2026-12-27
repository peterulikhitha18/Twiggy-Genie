"use client";

import React, { useState } from "react";
import { UtensilsCrossed } from "lucide-react";

import { cn } from "@/lib/utils";

const CATEGORY_MAP: Array<{ keywords: string[]; src: string }> = [
  {
    keywords: ["biryani", "pulao", "rice", "khichdi"],
    src: "/food/biryani.svg",
  },
  {
    keywords: [
      "south indian",
      "dosa",
      "idli",
      "vada",
      "uttapam",
      "pongal",
      "sambar",
    ],
    src: "/food/south-indian.svg",
  },
  {
    keywords: [
      "chinese",
      "asian",
      "noodle",
      "manchurian",
      "fried rice",
      "momo",
      "dimsum",
      "hakka",
    ],
    src: "/food/chinese.svg",
  },
  {
    keywords: [
      "dessert",
      "sweet",
      "gulab",
      "halwa",
      "cake",
      "ice cream",
      "brownie",
      "kheer",
      "rasmalai",
      "kulfi",
      "bakery",
    ],
    src: "/food/desserts.svg",
  },
  {
    keywords: ["salad", "healthy", "bowl", "soup", "protein", "millet"],
    src: "/food/healthy.svg",
  },
  {
    keywords: [
      "chai",
      "coffee",
      "lassi",
      "juice",
      "shake",
      "beverage",
      "drink",
      "tea",
      "mojito",
    ],
    src: "/food/beverages.svg",
  },
  {
    keywords: [
      "chaat",
      "street",
      "burger",
      "pizza",
      "sandwich",
      "wrap",
      "roll",
      "samosa",
      "pav",
      "fast food",
    ],
    src: "/food/street-food.svg",
  },
  {
    keywords: [
      "north indian",
      "paneer",
      "dal",
      "roti",
      "naan",
      "curry",
      "masala",
      "tandoor",
      "tikka",
      "mughlai",
      "thali",
      "punjabi",
      "indian",
    ],
    src: "/food/north-indian.svg",
  },
];

export function resolveVerifiedFoodAsset(
  name?: string,
  cuisine?: string,
  explicitImageUrl?: string | null
): string | null {
  if (explicitImageUrl !== undefined) {
    return explicitImageUrl && explicitImageUrl.trim().length > 0
      ? explicitImageUrl
      : null;
  }
  const haystack = `${cuisine || ""} ${name || ""}`.toLowerCase();
  for (const entry of CATEGORY_MAP) {
    if (entry.keywords.some((kw) => haystack.includes(kw))) {
      return entry.src;
    }
  }
  return null;
}

interface FoodVisualProps {
  name: string;
  cuisine?: string;
  imageUrl?: string | null;
  className?: string;
}

export function FoodVisual({
  name,
  cuisine,
  imageUrl,
  className,
}: FoodVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const src = resolveVerifiedFoodAsset(name, cuisine, imageUrl);

  if (!src || imgFailed) {
    return (
      <div
        role="img"
        aria-label={`${name} placeholder`}
        data-food-fallback="true"
        className={cn(
          "flex items-center justify-center rounded-xl border border-[#E8DFD1] bg-gradient-to-br from-[#FFF7ED] to-[#FBF8F3] text-[#F97316]",
          className
        )}
      >
        <div className="flex flex-col items-center gap-1 px-2 text-center">
          <UtensilsCrossed className="h-5 w-5" />
          <span className="text-[10px] font-medium text-[#78716C] line-clamp-1">
            {cuisine || "Freshly Prepared"}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-[#E8DFD1] bg-[#FFF7ED]",
        className
      )}
    >
      <img
        src={src}
        alt={name}
        loading="lazy"
        onError={() => setImgFailed(true)}
        className="h-full w-full object-cover"
      />
    </div>
  );
}
