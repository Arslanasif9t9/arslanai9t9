import { useEffect, useState } from "react";
import { Logo } from "./Logo";

export function Splash({ onDone }: { onDone: () => void }) {
  const [fade, setFade] = useState(false);
  useEffect(() => {
    const t1 = setTimeout(() => setFade(true), 1200);
    const t2 = setTimeout(onDone, 1500);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [onDone]);

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background transition-opacity duration-300 ${
        fade ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <div
        className="anim-pulse-glow rounded-3xl opacity-0"
        style={{ animation: "msgIn 400ms ease-out both" }}
      >
        <Logo size={88} className="rounded-3xl" />
      </div>
      <div
        className="mt-5 text-3xl font-bold text-grad opacity-0"
        style={{ animation: "msgIn 400ms 300ms ease-out both" }}
      >
        arslan9t9
      </div>
      <div
        className="mt-2 text-sm text-muted-foreground opacity-0"
        style={{ animation: "msgIn 300ms 500ms ease-out both" }}
      >
        AI Assistant
      </div>
      <div
        className="absolute bottom-14 flex gap-1.5 opacity-0"
        style={{ animation: "msgIn 300ms 700ms ease-out both" }}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-primary anim-dot" />
        <span className="h-1.5 w-1.5 rounded-full bg-primary anim-dot" style={{ animationDelay: "0.15s" }} />
        <span className="h-1.5 w-1.5 rounded-full bg-primary anim-dot" style={{ animationDelay: "0.3s" }} />
      </div>
    </div>
  );
}
