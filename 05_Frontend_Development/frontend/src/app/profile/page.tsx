"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Loader2,
  MapPin,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ApiError, apiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import {
  CITY_COORDINATES,
  COMMON_ALLERGENS,
  DIET_OPTIONS,
  OFFICIAL_CITIES,
  type DeliveryAddress,
  type DietType,
} from "@/lib/types";
import { cn } from "@/lib/utils";

export default function ProfilePage() {
  const { user, token, isLoading, updateProfile } = useAuth();
  const router = useRouter();

  const [fullName, setFullName] = useState("");
  const [diet, setDiet] = useState<DietType>("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [customAllergen, setCustomAllergen] = useState("");
  const [city, setCity] = useState<string>("Bengaluru");
  const [budgetInr, setBudgetInr] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [addresses, setAddresses] = useState<DeliveryAddress[]>([]);
  const [loadingAddresses, setLoadingAddresses] = useState(true);
  const [addrError, setAddrError] = useState<string | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [addrLabel, setAddrLabel] = useState("Home");
  const [addrLine, setAddrLine] = useState("");
  const [addrCity, setAddrCity] = useState<string>("Bengaluru");
  const [addrPincode, setAddrPincode] = useState("");
  const [addrLat, setAddrLat] = useState("12.9716");
  const [addrLng, setAddrLng] = useState("77.5946");
  const [addrDefault, setAddrDefault] = useState(true);
  const [savingAddr, setSavingAddr] = useState(false);

  const loadAddresses = useCallback(async (authToken: string) => {
    setLoadingAddresses(true);
    setAddrError(null);
    try {
      const list = await apiClient.listAddresses(authToken);
      setAddresses(list);
    } catch (err) {
      setAddrError(
        err instanceof ApiError ? err.message : "Failed to load addresses."
      );
    } finally {
      setLoadingAddresses(false);
    }
  }, []);

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/login");
    }
  }, [isLoading, user, router]);

  useEffect(() => {
    if (user) {
      setFullName(user.full_name || "");
      setDiet(user.diet);
      setAllergens(user.allergens);
      setCity(user.city);
      setBudgetInr(user.budget_inr !== null ? String(user.budget_inr) : "");
      setAddrCity(user.city);
      const coords = CITY_COORDINATES[user.city] ?? CITY_COORDINATES.Bengaluru;
      setAddrLat(String(coords.lat));
      setAddrLng(String(coords.lng));
    }
  }, [user]);

  useEffect(() => {
    if (token && user) {
      void loadAddresses(token);
    }
  }, [token, user, loadAddresses]);

  const toggleAllergen = (item: string) => {
    setAllergens((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item]
    );
  };

  const addCustomAllergen = () => {
    const cleaned = customAllergen.trim().toLowerCase();
    if (!cleaned) return;
    if (!allergens.includes(cleaned)) {
      setAllergens((prev) => [...prev, cleaned]);
    }
    setCustomAllergen("");
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileNotice(null);

    const parsedBudget = budgetInr.trim() ? Number(budgetInr) : null;
    if (parsedBudget !== null && (Number.isNaN(parsedBudget) || parsedBudget < 0)) {
      setProfileError("Budget must be a valid non-negative amount in INR.");
      return;
    }

    setSavingProfile(true);
    try {
      await updateProfile({
        full_name: fullName.trim() || undefined,
        diet,
        allergens,
        city,
        budget_inr: parsedBudget,
      });
      setProfileNotice(
        "Preferences saved. Any pending order previews were automatically refreshed."
      );
    } catch (err) {
      setProfileError(
        err instanceof ApiError ? err.message : "Failed to save preferences."
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCitySelectInModal = (newCity: string) => {
    setAddrCity(newCity);
    const coords = CITY_COORDINATES[newCity];
    if (coords) {
      setAddrLat(String(coords.lat));
      setAddrLng(String(coords.lng));
    }
  };

  const handleCreateAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setAddrError(null);
    setSavingAddr(true);
    try {
      await apiClient.createAddress(token, {
        label: addrLabel.trim(),
        address_line: addrLine.trim(),
        city: addrCity,
        pincode: addrPincode.trim() || undefined,
        lat: Number(addrLat),
        lng: Number(addrLng),
        is_default: addrDefault,
      });
      setAddrLine("");
      setAddrPincode("");
      setAddOpen(false);
      await loadAddresses(token);
    } catch (err) {
      setAddrError(
        err instanceof ApiError ? err.message : "Failed to add address."
      );
    } finally {
      setSavingAddr(false);
    }
  };

  const handleSetDefaultAddress = async (addressId: string) => {
    if (!token) return;
    setAddrError(null);
    try {
      await apiClient.updateAddress(token, addressId, { is_default: true });
      await loadAddresses(token);
    } catch (err) {
      setAddrError(
        err instanceof ApiError ? err.message : "Failed to update default address."
      );
    }
  };

  const handleDeleteAddress = async (addressId: string) => {
    if (!token) return;
    setAddrError(null);
    try {
      await apiClient.deleteAddress(token, addressId);
      await loadAddresses(token);
    } catch (err) {
      setAddrError(
        err instanceof ApiError ? err.message : "Failed to delete address."
      );
    }
  };

  if (isLoading || !user) {
    return (
      <div className="mx-auto flex max-w-7xl items-center justify-center px-4 py-20">
        <Loader2 className="h-6 w-6 animate-spin text-[#F97316]" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-6">
        <h1 className="font-heading text-2xl font-bold text-[#1F2937]">
          Profile &amp; Food Safety Preferences
        </h1>
        <p className="mt-1 text-sm text-[#57534E]">
          Signed in as <span className="font-medium text-[#1F2937]">{user.email}</span>
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex items-center gap-2 text-[#15803D]">
              <ShieldCheck className="h-5 w-5" />
              <span className="text-xs font-semibold uppercase tracking-wide">
                Dietary &amp; Allergen Guardrails
              </span>
            </div>
            <CardTitle>Food Preferences</CardTitle>
            <CardDescription>
              All backend searches, menus, and cart validations enforce these
              settings automatically.
            </CardDescription>
          </CardHeader>

          <CardContent>
            {profileError && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-[#FEE2E2] p-3 text-sm text-[#B91C1C]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{profileError}</span>
              </div>
            )}
            {profileNotice && (
              <div
                role="status"
                className="mb-4 flex items-start gap-2 rounded-xl border border-green-200 bg-[#DCFCE7] p-3 text-sm text-[#15803D]"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{profileNotice}</span>
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="profile-name" className="text-sm font-medium">
                    Full Name
                  </label>
                  <Input
                    id="profile-name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your name"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="profile-budget" className="text-sm font-medium">
                    Default Max Budget (₹)
                  </label>
                  <Input
                    id="profile-budget"
                    type="number"
                    min={0}
                    step="1"
                    value={budgetInr}
                    onChange={(e) => setBudgetInr(e.target.value)}
                    placeholder="e.g. 500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="profile-city" className="text-sm font-medium">
                  Default City
                </label>
                <select
                  id="profile-city"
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

              <div className="space-y-2">
                <span className="text-sm font-medium block">Diet</span>
                <div className="grid gap-2 sm:grid-cols-2">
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
                        <div className="flex items-center justify-between text-sm font-semibold">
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
                  Declared Allergens
                </span>
                <div className="flex flex-wrap gap-2">
                  {Array.from(new Set([...COMMON_ALLERGENS, ...allergens])).map(
                    (item) => {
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
                    }
                  )}
                </div>

                <div className="flex gap-2 pt-1">
                  <Input
                    value={customAllergen}
                    onChange={(e) => setCustomAllergen(e.target.value)}
                    placeholder="Add custom allergen (e.g. sesame)"
                    className="h-10"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={addCustomAllergen}
                    className="h-10 shrink-0"
                  >
                    Add
                  </Button>
                </div>
              </div>

              <Button
                type="submit"
                variant="primary"
                disabled={savingProfile}
                className="w-full sm:w-auto"
              >
                {savingProfile ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save Preferences"
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="flex flex-row items-start justify-between gap-2">
            <div>
              <CardTitle>Delivery Addresses</CardTitle>
              <CardDescription>
                Used for distance-based delivery ETA and checkout.
              </CardDescription>
            </div>

            <Dialog open={addOpen} onOpenChange={setAddOpen}>
              <DialogTrigger asChild>
                <Button variant="subtle" size="sm">
                  <Plus className="h-4 w-4" />
                  Add Address
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Add Delivery Address</DialogTitle>
                  <DialogDescription>
                    Select a city to auto-fill city-center coordinates or enter
                    exact coordinates.
                  </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleCreateAddress} className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Label</label>
                      <Input
                        required
                        value={addrLabel}
                        onChange={(e) => setAddrLabel(e.target.value)}
                        placeholder="Home / Office"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">City</label>
                      <select
                        value={addrCity}
                        onChange={(e) => handleCitySelectInModal(e.target.value)}
                        className="flex h-11 w-full rounded-xl border border-[#E8DFD1] bg-white px-3 text-sm"
                      >
                        {OFFICIAL_CITIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium">Address Line</label>
                    <Input
                      required
                      value={addrLine}
                      onChange={(e) => setAddrLine(e.target.value)}
                      placeholder="Indiranagar 100ft Road"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Pincode</label>
                      <Input
                        value={addrPincode}
                        onChange={(e) => setAddrPincode(e.target.value)}
                        placeholder="560038"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Latitude</label>
                      <Input
                        required
                        type="number"
                        step="any"
                        value={addrLat}
                        onChange={(e) => setAddrLat(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Longitude</label>
                      <Input
                        required
                        type="number"
                        step="any"
                        value={addrLng}
                        onChange={(e) => setAddrLng(e.target.value)}
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-sm text-[#57534E]">
                    <input
                      type="checkbox"
                      checked={addrDefault}
                      onChange={(e) => setAddrDefault(e.target.checked)}
                      className="h-4 w-4 accent-[#F97316]"
                    />
                    Set as default delivery address
                  </label>

                  <Button
                    type="submit"
                    variant="primary"
                    className="w-full"
                    disabled={savingAddr}
                  >
                    {savingAddr ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Saving Address...
                      </>
                    ) : (
                      "Save Address"
                    )}
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          </CardHeader>

          <CardContent className="space-y-3">
            {addrError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-[#FEE2E2] p-3 text-xs text-[#B91C1C]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{addrError}</span>
              </div>
            )}

            {loadingAddresses ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin text-[#F97316]" />
              </div>
            ) : addresses.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E8DFD1] bg-[#FBF8F3] p-6 text-center text-sm text-[#57534E]">
                No delivery addresses saved yet. Add one for accurate distance
                ETAs.
              </div>
            ) : (
              addresses.map((addr) => (
                <div
                  key={addr.address_id}
                  className="rounded-xl border border-[#E8DFD1] bg-[#FBF8F3] p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-[#F97316]" />
                        <span className="text-sm font-semibold text-[#1F2937]">
                          {addr.label}
                        </span>
                        {addr.is_default && <Badge variant="safe">Default</Badge>}
                      </div>
                      <p className="text-xs text-[#57534E]">
                        {addr.address_line}, {addr.city}
                        {addr.pincode ? ` - ${addr.pincode}` : ""}
                      </p>
                      <p className="font-mono text-[11px] text-[#78716C] tabular-nums">
                        ({addr.lat.toFixed(4)}, {addr.lng.toFixed(4)})
                      </p>
                    </div>

                    <div className="flex items-center gap-1">
                      {!addr.is_default && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void handleSetDefaultAddress(addr.address_id)}
                        >
                          Make Default
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete ${addr.label}`}
                        onClick={() => void handleDeleteAddress(addr.address_id)}
                        className="text-[#B91C1C] hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
