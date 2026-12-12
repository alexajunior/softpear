import { Suspense } from "react";
import CommandCenter from "@/components/CommandCenter";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-400">
          Loading Softpear Trust Command Center...
        </div>
      }
    >
      <CommandCenter />
    </Suspense>
  );
}
