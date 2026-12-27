"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Check, Loader2, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import {
  COMMON_ALLERGENS,
  DIET_OPTIONS,
  OFFICIAL_CITIES,
  type DietType,
} from "@/lib/types";
import { cn } from "@/lib/utils";

export default function SignupPage() {
  const { signup } = useAuth();
  const router = useRouter();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [city, setCity] = useState<string>("Bengaluru");
  const [diet, setDiet] = useState<DietType>("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [budgetInr, setBudgetInr] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleAllergen = (item: string) => {
    setAllergens((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    const parsedBudget = budgetInr.trim() ? Number(budgetInr) : null;
    if (parsedBudget !== null && (Number.isNaN(parsedBudget) || parsedBudget < 0)) {
      setError("Budget must be a valid positive amount in INR.");
      return;
    }

    setSubmitting(true);
    try {
      await signup({
        email: email.trim(),
        password,
        full_name: fullName.trim() || undefined,
        diet,
        allergens,
        city,
        budget_inr: parsedBudget,
      });
      router.push("/profile");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Something went wrong while creating your account.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-8 sm:py-12">
      <Card>
        <CardHeader>
          <div className="mb-1 flex items-center gap-2 text-[#F97316]">
            <ShieldCheck className="h-5 w-5" />
            <span className="text-xs font-semibold uppercase tracking-wide">
              Food Safety Profile
            </span>
          </div>
          <CardTitle className="text-2xl">Create your Twiggy Genie account</CardTitle>
          <CardDescription>
            Set your diet, allergens, and city so every recommendation stays
            safe.
          </CardDescription>
        </CardHeader>

        <CardContent>
          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-[#FEE2E2] p-3 text-sm text-[#B91C1C]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="full-name" className="text-sm font-medium">
                Full Name
              </label>
              <Input
                id="full-name"
                type="text"
                placeholder="Aarav Sharma"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="email" className="text-sm font-medium">
                Email Address
              </label>
              <Input
                id="email"
                type="email"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="password" className="text-sm font-medium">
                Password (min 8 characters)
              </label>
              <Input
                id="password"
                type="password"
                required
                minLength={8}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="city" className="text-sm font-medium">
                  Default City
                </label>
                <select
                  id="city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="flex h-11 w-full rounded-xl border border-[#E8DFD1] bg-white px-3 text-sm text-[#1F2937] focus:border-[#F97316] focus:outline-none focus:ring-2 focus:ring-orange-500/25"
                >
                  {OFFICIAL_CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="budget" className="text-sm font-medium">
                  Max Budget (₹, optional)
                </label>
                <Input
                  id="budget"
                  type="number"
                  min={0}
                  step="1"
                  placeholder="500"
                  value={budgetInr}
                  onChange={(e) => setBudgetInr(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-sm font-medium block">Dietary Preference</span>
              <div className="grid grid-cols-2 gap-2">
                {DIET_OPTIONS.map((opt) => {
                  const selected = diet === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setDiet(opt.value)}
                      className={cn(
                        "rounded-xl border p-3 text-left transition-colors cursor-pointer",
                        selected
                          ? "border-[#F97316] bg-[#FFF7ED]"
                          : "border-[#E8DFD1] bg-white hover:bg-[#FBF8F3]"
                      )}
                    >
                      <div className="flex items-center justify-between text-sm font-semibold text-[#1F2937]">
                        <span>{opt.label}</span>
                        {selected && <Check className="h-4 w-4 text-[#F97316]" />}
                      </div>
                      <p className="mt-0.5 text-xs text-[#57534E]">
                        {opt.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-sm font-medium block">
                Declared Allergens (optional)
              </span>
              <div className="flex flex-wrap gap-2">
                {COMMON_ALLERGENS.map((item) => {
                  const active = allergens.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => toggleAllergen(item)}
                      className={cn(
                        "rounded-full border px-3 py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer",
                        active
                          ? "border-red-300 bg-[#FEE2E2] text-[#B91C1C]"
                          : "border-[#E8DFD1] bg-[#F5EFE6] text-[#57534E] hover:bg-[#EFE7DA]"
                      )}
                    >
                      {active ? `Avoid: ${item}` : item.replace("_", " ")}
                    </button>
                  );
                })}
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              disabled={submitting}
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creating Account...
                </>
              ) : (
                "Create Account"
              )}
            </Button>
          </form>

          <p className="mt-5 text-center text-sm text-[#57534E]">
            Already have an account?{" "}
            <Link href="/login" className="font-semibold text-[#F97316] hover:underline">
              Log in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
