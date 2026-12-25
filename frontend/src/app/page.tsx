"use client";

import Link from "next/link";
import {
  ArrowRight,
  Clock,
  ShieldCheck,
  Sparkles,
  Terminal,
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
import { useAuth } from "@/lib/auth-context";

const SAMPLE_PROMPTS = [
  "Spicy veg dinner under ₹300 in 30 mins",
  "Jain lunch nearby with no peanuts",
  "High-rated South Indian breakfast in Bengaluru",
  "Track my active order status",
];

export default function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-16">
      <section className="mx-auto max-w-3xl text-center">
        <Badge variant="orange" className="mb-4 px-3.5 py-1 text-xs">
          <Sparkles className="h-3.5 w-3.5" />
          Powered by Model Context Protocol (MCP)
        </Badge>
        <h1 className="font-heading text-3xl font-bold tracking-tight text-[#1F2937] sm:text-5xl sm:leading-tight">
          Order food that respects your{" "}
          <span className="text-[#F97316]">diet, allergens &amp; budget</span>
        </h1>
        <p className="mt-4 text-base text-[#57534E] sm:text-lg">
          Twiggy Genie pairs conversational AI with strict backend safety
          guardrails, distance-based delivery ETAs, and explicit order
          confirmation—never placing an order without your approval.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          {user ? (
            <>
              <Button variant="primary" size="lg" asChild>
                <Link href="/profile">
                  Manage Food Profile
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button variant="secondary" size="lg" asChild>
                <Link href="/chat">Open Genie Workspace</Link>
              </Button>
            </>
          ) : (
            <>
              <Button variant="primary" size="lg" asChild>
                <Link href="/signup">
                  Start Ordering with Genie
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button variant="secondary" size="lg" asChild>
                <Link href="/login">Log in to Your Account</Link>
              </Button>
            </>
          )}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
          {SAMPLE_PROMPTS.map((prompt) => (
            <span
              key={prompt}
              className="rounded-full border border-[#E8DFD1] bg-[#F5EFE6] px-3.5 py-1.5 text-xs font-medium text-[#57534E]"
            >
              “{prompt}”
            </span>
          ))}
        </div>
      </section>

      <section className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-[#DCFCE7] text-[#15803D]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <CardTitle>Allergen &amp; Jain Safe</CardTitle>
            <CardDescription>
              Enforces Veg, Jain, Eggetarian, and Non-Veg rules in backend
              code, flagging unverified allergen lists so nothing unsafe slips
              into your cart.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="safe">Veg &amp; Jain</Badge>
              <Badge variant="info">Eggetarian</Badge>
              <Badge variant="warn">Unverified Alert</Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF7ED] text-[#F97316]">
              <Clock className="h-5 w-5" />
            </div>
            <CardTitle>Distance-Based ETA</CardTitle>
            <CardDescription>
              Calculates realistic delivery times from dish preparation plus
              live distance to your delivery address across 120 restaurants in 6
              cities.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="orange">6 Official Cities</Badge>
              <Badge variant="default">Closed-Store Guard</Badge>
            </div>
          </CardContent>
        </Card>

        <Card className="sm:col-span-2 lg:col-span-1">
          <CardHeader>
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0369A1]">
              <Terminal className="h-5 w-5" />
            </div>
            <CardTitle>Powered by MCP</CardTitle>
            <CardDescription>
              Every action runs through typed Streamable HTTP MCP tools with
              single-use confirmation IDs and extra verification above ₹2,000.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="info">8 Official Tools</Badge>
              <Badge variant="warn">&gt; ₹2,000 Re-Confirm</Badge>
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
