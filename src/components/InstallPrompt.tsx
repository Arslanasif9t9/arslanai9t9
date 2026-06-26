import { useEffect, useState } from "react";

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallPrompt() {
  const [bipEvent, setBipEvent] = useState<BIPEvent | null>(null);
  const [show, setShow] = useState(false);
  const [iosHint, setIosHint] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (localStorage.getItem("a9-install-dismissed") === "1") return;
    if (window.matchMedia("(display-mode: standalone)").matches) return;

    const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent) && !/CriOS|FxiOS/.test(navigator.userAgent);
    const handler = (e: Event) => {
      e.preventDefault();
      setBipEvent(e as BIPEvent);
      setTimeout(() => setShow(true), 3000);
    };
    window.addEventListener("beforeinstallprompt", handler);

    if (isIos) {
      setTimeout(() => {
        setIosHint(true);
        setShow(true);
      }, 3000);
    }
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  function dismiss() {
    localStorage.setItem("a9-install-dismissed", "1");
    setShow(false);
  }
  async function install() {
    if (!bipEvent) return dismiss();
    await bipEvent.prompt();
    await bipEvent.userChoice;
    dismiss();
  }

  if (!show) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-50 p-4 anim-msg-in">
      <div className="glass mx-auto max-w-md rounded-2xl p-4 shadow-xl">
        <div className="text-sm font-semibold">📲 Install Arslan9t9 App</div>
        <div className="mt-1 text-xs text-muted-foreground">
          {iosHint
            ? "Tap the Share button then 'Add to Home Screen' to install."
            : "Get the full app experience."}
        </div>
        <div className="mt-3 flex gap-2 justify-end">
          <button onClick={dismiss} className="text-xs px-3 py-1.5 rounded-lg text-muted-foreground">
            Maybe Later
          </button>
          {!iosHint && (
            <button
              onClick={install}
              className="text-xs px-3 py-1.5 rounded-lg grad-primary text-white font-semibold"
            >
              Install Now
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
