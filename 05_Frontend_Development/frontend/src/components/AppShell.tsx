"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Receipt,
  Sparkles,
  Store,
  User as UserIcon,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/chat", label: "Genie Chat", icon: MessageSquare },
  { href: "/restaurants", label: "Restaurants", icon: Store },
  { href: "/orders", label: "Orders", icon: Receipt },
  { href: "/profile", label: "Profile", icon: UserIcon },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, backendOffline, logout, retryConnection } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    router.replace("/login");
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF8F3] text-[#1F2937]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-[#F97316] focus:px-3 focus:py-2 focus:text-white"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-40 h-16 border-b border-[#E8DFD1] bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href={user ? "/profile" : "/"}
              className="flex items-center gap-2.5 font-heading text-lg font-bold tracking-tight text-[#1F2937]"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F97316] text-white shadow-xs">
                <Sparkles className="h-5 w-5" />
              </span>
              <span>Twiggy Genie</span>
            </Link>

            {user && (
              <Link
                href="/profile"
                className="hidden lg:inline-flex items-center gap-1.5 rounded-full border border-[#E8DFD1] bg-[#FFF7ED] px-3 py-1 text-xs font-medium text-[#57534E] hover:border-orange-300"
              >
                <MapPin className="h-3.5 w-3.5 text-[#F97316]" />
                <span>{user.city}</span>
                <span className="text-[#E8DFD1]">|</span>
                <span className="capitalize text-[#15803D] font-semibold">
                  {user.diet}
                </span>
                {user.budget_inr !== null && (
                  <>
                    <span className="text-[#E8DFD1]">|</span>
                    <span className="tabular-nums">₹{user.budget_inr}</span>
                  </>
                )}
              </Link>
            )}
          </div>

          {user ? (
            <nav
              aria-label="Main"
              className="hidden md:flex items-center gap-1.5"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors",
                      active
                        ? "bg-[#FFF7ED] text-[#EA580C] border border-orange-200"
                        : "text-[#57534E] hover:bg-[#F5EFE6] hover:text-[#1F2937]"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
              <Button
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                className="ml-1 text-[#57534E]"
              >
                <LogOut className="h-4 w-4" />
                <span>Logout</span>
              </Button>
            </nav>
          ) : (
            <div className="hidden md:flex items-center gap-2.5">
              <Button variant="ghost" size="sm" asChild>
                <Link href="/login">Log in</Link>
              </Button>
              <Button variant="primary" size="sm" asChild>
                <Link href="/signup">Sign up</Link>
              </Button>
            </div>
          )}

          <button
            type="button"
            className="inline-flex md:hidden items-center justify-center rounded-xl border border-[#E8DFD1] p-2 text-[#57534E] hover:bg-[#F5EFE6]"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="border-b border-[#E8DFD1] bg-white px-4 py-3 md:hidden shadow-md">
            {user ? (
              <div className="flex flex-col gap-1.5">
                <div className="mb-2 flex items-center justify-between rounded-xl bg-[#FBF8F3] px-3 py-2 text-xs">
                  <span className="font-medium text-[#1F2937]">
                    {user.full_name || user.email}
                  </span>
                  <Badge variant="safe" className="capitalize">
                    {user.city} · {user.diet}
                  </Badge>
                </div>
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        "flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium",
                        active
                          ? "bg-[#FFF7ED] text-[#EA580C]"
                          : "text-[#57534E] hover:bg-[#F5EFE6]"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </Link>
                  );
                })}
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={handleLogout}
                  className="mt-1 justify-start"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Log out</span>
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <Button variant="secondary" asChild onClick={() => setMobileOpen(false)}>
                  <Link href="/login">Log in</Link>
                </Button>
                <Button variant="primary" asChild onClick={() => setMobileOpen(false)}>
                  <Link href="/signup">Create Account</Link>
                </Button>
              </div>
            )}
          </div>
        )}
      </header>

      {backendOffline && (
        <div
          role="alert"
          className="border-b border-amber-200 bg-[#FEF3C7] px-4 py-2.5 text-sm text-[#B45309]"
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-medium">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Unable to reach Twiggy Commerce Backend. Start the backend server
                and retry.
              </span>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void retryConnection()}
            >
              Retry
            </Button>
          </div>
        </div>
      )}

      <main id="main-content" className="flex-1">
        {children}
      </main>
    </div>
  );
}
