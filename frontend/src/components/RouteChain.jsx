import { Fragment } from "react";
import { ChevronRight } from "lucide-react";

export const RouteChain = ({ steps, current = null, testid = "route-chain" }) => {
  if (!steps?.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5" data-testid={testid}>
      <span aria-hidden="true">📍</span>
      {steps.map((s, i) => {
        const state = current == null ? "future" : i < current ? "done" : i === current ? "now" : "future";
        return (
          <Fragment key={`${s}-${i}`}>
            {i > 0 && <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" aria-hidden="true" />}
            <span data-testid={`${testid}-step-${i}`} aria-current={state === "now" ? "step" : undefined}
              className={`text-xs px-2.5 py-1 rounded-full border whitespace-nowrap ${
                state === "now" ? "bg-[#c5a572] text-black border-[#c5a572] font-bold shadow-[0_0_12px_rgba(197,165,114,0.5)]"
                : state === "done" ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                : "bg-white/5 text-zinc-300 border-white/10"}`}>
              {state === "done" ? "✓ " : ""}{s}
            </span>
          </Fragment>
        );
      })}
    </div>
  );
};
