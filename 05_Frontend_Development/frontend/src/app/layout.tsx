import type { Metadata } from "next";
import { Suspense } from "react";

import { AppShell } from "@/components/AppShell";
import { CheckoutModals } from "@/components/CheckoutModals";
import { AuthProvider } from "@/lib/auth-context";
import { CartProvider } from "@/lib/cart-context";
import "./globals.css";

export const metadata: Metadata = {
  title: "Twiggy Genie — AI-Powered Food Ordering Platform",
  description:
    "Order food with an AI culinary concierge that respects your diet, allergens, budget, and delivery ETA.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <AuthProvider>
          <CartProvider>
            <Suspense fallback={<div className="min-h-screen bg-[#FBF8F3]" />}>
              <AppShell>{children}</AppShell>
              <CheckoutModals />
            </Suspense>
          </CartProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
