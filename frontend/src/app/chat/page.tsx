"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

import { LiveCartPanel } from "@/components/LiveCartPanel";
import { ChatWorkspace } from "@/components/chat/ChatWorkspace";
import { useAuth } from "@/lib/auth-context";

export default function ChatPage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/login");
    }
  }, [isLoading, user, router]);

  if (isLoading || !user) {
    return (
      <div className="mx-auto flex max-w-7xl items-center justify-center px-4 py-20">
        <Loader2 className="h-6 w-6 animate-spin text-[#F97316]" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 pb-24 lg:pb-6">
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        <div className="flex-1 min-w-0 w-full">
          <ChatWorkspace />
        </div>
        <LiveCartPanel />
      </div>
    </div>
  );
}
