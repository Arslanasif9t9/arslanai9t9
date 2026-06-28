import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Logo } from "@/components/Logo";
import { Splash } from "@/components/Splash";
import { InstallPrompt } from "@/components/InstallPrompt";
import { sendChatMessage, loadSessionMessages } from "@/lib/chat.functions";
import { Send } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Arslan9t9 AI Assistant" },
      { name: "description", content: "Chat with Arslan's personal AI assistant." },
      { property: "og:title", content: "Arslan9t9 AI Assistant" },
      { property: "og:description", content: "Chat with Arslan's personal AI assistant." },
    ],
  }),
  component: ChatPage,
});

type Msg = {
  id?: string;
  role: "user" | "assistant" | "admin" | "system";
  content: string;
  created_at?: string;
};

const GUEST_KEY = "a9-guest-id";
const NAME_KEY = "a9-user-name";
const NAME_ASKED_KEY = "a9-name-asked";
const MAX_LOCAL = 100;
const SIX_HOURS = 6 * 60 * 60 * 1000;

function storageKey(guestId: string) {
  return `chat_history_${guestId}`;
}

function sanitizeName(raw: string) {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\- ]/g, "").trim().slice(0, 24);
  return cleaned;
}

function randomDigits() {
  return Math.floor(1000 + Math.random() * 9000);
}

function ChatPage() {
  const [showSplash, setShowSplash] = useState(true);
  const [needName, setNeedName] = useState(false);
  const [guestId, setGuestId] = useState<string | null>(null);
  const [userName, setUserName] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [online, setOnline] = useState(true);
  const [profilePic, setProfilePic] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const didInitialScroll = useRef(false);

  const sendFn = useServerFn(sendChatMessage);
  const loadFn = useServerFn(loadSessionMessages);

  // Bootstrap identity in parallel with splash
  useEffect(() => {
    if (typeof window === "undefined") return;
    const existing = localStorage.getItem(GUEST_KEY);
    const name = localStorage.getItem(NAME_KEY);
    const asked = localStorage.getItem(NAME_ASKED_KEY);
    if (existing) {
      setGuestId(existing);
      if (name) setUserName(name);
    } else if (!asked) {
      setNeedName(true);
    } else {
      const id = `Guest_${randomDigits()}`;
      localStorage.setItem(GUEST_KEY, id);
      setGuestId(id);
    }

    supabase
      .from("admin_profile")
      .select("profile_picture_url")
      .limit(1)
      .single()
      .then(({ data }) => {
        if (data?.profile_picture_url) setProfilePic(data.profile_picture_url);
      });
  }, []);

  // Load history from localStorage + reset if 6h gap
  useEffect(() => {
    if (!guestId) return;
    try {
      const raw = localStorage.getItem(storageKey(guestId));
      if (!raw) return;
      const parsed = JSON.parse(raw) as { messages: Msg[]; lastAt: number };
      if (Date.now() - parsed.lastAt > SIX_HOURS && parsed.messages.length > 0) {
        // Reset and show divider
        const fresh: Msg[] = [
          { role: "system", content: "— New conversation started —" },
        ];
        setMessages(fresh);
        localStorage.setItem(
          storageKey(guestId),
          JSON.stringify({ messages: fresh, lastAt: Date.now() }),
        );
      } else {
        setMessages(parsed.messages.slice(-MAX_LOCAL));
      }
    } catch {
      // ignore
    }
  }, [guestId]);

  // Load session id + blocked status + merge any admin messages we missed
  useEffect(() => {
    if (!guestId) return;
    loadFn({ data: { guestId } })
      .then((r) => {
        setSessionId(r.sessionId);
        setBlocked(r.isBlocked);
        const serverAdmin = (r.messages ?? []).filter(
          (m: { role: string }) => m.role === "admin",
        );
        if (serverAdmin.length === 0) return;
        setMessages((prev) => {
          const existing = new Set(
            prev
              .filter((m) => m.role === "admin")
              .map((m) => `${m.content}::${m.created_at ?? ""}`),
          );
          const toAdd = serverAdmin
            .filter(
              (m: { content: string; created_at: string }) =>
                !existing.has(`${m.content}::${m.created_at}`),
            )
            .map((m: { content: string; created_at: string }) => ({
              role: "admin" as const,
              content: m.content,
              created_at: m.created_at,
            }));
          if (toAdd.length === 0) return prev;
          // Insert in chronological order at end (admin msgs are latest deliveries)
          return [...prev, ...toAdd];
        });
      })
      .catch(() => {});
  }, [guestId, loadFn]);

  // Realtime admin replies + blocked updates
  useEffect(() => {
    if (!sessionId) return;
    const channel = supabase
      .channel(`session-${sessionId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `session_id=eq.${sessionId}` },
        (payload) => {
          const m = payload.new as { role: string; content: string; created_at: string };
          if (m.role !== "admin") return;
          setMessages((prev) => {
            const key = `${m.content}::${m.created_at}`;
            const dup = prev.some(
              (x) => x.role === "admin" && `${x.content}::${x.created_at ?? ""}` === key,
            );
            if (dup) return prev;
            return [...prev, { role: "admin", content: m.content, created_at: m.created_at }];
          });
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "chat_sessions", filter: `id=eq.${sessionId}` },
        (payload) => {
          const s = payload.new as { is_blocked: boolean };
          setBlocked(s.is_blocked);
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [sessionId]);

  // Online state
  useEffect(() => {
    if (typeof window === "undefined") return;
    const u = () => setOnline(navigator.onLine);
    u();
    window.addEventListener("online", u);
    window.addEventListener("offline", u);
    return () => {
      window.removeEventListener("online", u);
      window.removeEventListener("offline", u);
    };
  }, []);

  // Persist
  useEffect(() => {
    if (typeof window === "undefined" || !guestId) return;
    localStorage.setItem(
      storageKey(guestId),
      JSON.stringify({ messages: messages.slice(-MAX_LOCAL), lastAt: Date.now() }),
    );
  }, [messages, guestId]);

  // Auto-scroll: instant on first load, smooth thereafter
  useEffect(() => {
    if (showSplash || needName) return;
    if (!didInitialScroll.current) {
      didInitialScroll.current = true;
      requestAnimationFrame(() => {
        endRef.current?.scrollIntoView({ behavior: "instant" as ScrollBehavior });
      });
    } else {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, sending, showSplash, needName]);

  async function handleSend() {
    const text = input.trim();
    if (!text || sending || blocked || !guestId) return;
    setInput("");
    const next: Msg[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setSending(true);
    try {
      const payloadMsgs = next
        .filter((m) => m.role !== "system")
        .slice(-20)
        .map((m) => ({ role: m.role as "user" | "assistant" | "admin", content: m.content }));
      const r = await sendFn({ data: { guestId, messages: payloadMsgs } });
      if ("error" in r) {
        if (r.error === "blocked") {
          setBlocked(true);
        } else {
          toast.error("Assistant is temporarily unavailable. Please try again in a moment.");
        }
      } else {
        setMessages((m) => [...m, { role: "assistant", content: r.reply }]);
      }
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setSending(false);
    }
  }

  function commitName(name: string | null) {
    const digits = randomDigits();
    let id: string;
    if (name) {
      const safe = name.replace(/\s+/g, "");
      id = `${safe}_${digits}`;
      localStorage.setItem(NAME_KEY, name);
      setUserName(name);
    } else {
      id = `Guest_${digits}`;
    }
    localStorage.setItem(GUEST_KEY, id);
    localStorage.setItem(NAME_ASKED_KEY, "1");
    setGuestId(id);
    setNeedName(false);
  }

  return (
    <>
      {showSplash && <Splash onDone={() => setShowSplash(false)} />}
      {!showSplash && needName && <NamePopup onDone={commitName} />}

      <div
        className="fixed inset-0 flex flex-col bg-background overflow-hidden"
        style={{ height: "100dvh" }}
      >
        {/* decorative orbs */}
        <div className="pointer-events-none absolute -top-32 -left-32 h-96 w-96 rounded-full bg-primary/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-accent/20 blur-3xl" />

        {/* Header — fixed */}
        <header className="shrink-0 z-20 glass border-b border-border/50 px-4 py-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Logo size={32} className="shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-bold text-grad leading-none truncate">
                {userName ? `Hi, ${userName} 👋` : "arslan9t9"}
              </div>
              <div className="text-[10px] text-muted-foreground mt-0.5">AI Assistant</div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className={`h-2 w-2 rounded-full ${online ? "bg-success" : "bg-muted-foreground"}`} />
            <span className="text-xs text-muted-foreground">{online ? "Online" : "Offline"}</span>
          </div>
        </header>

        {!online && (
          <div className="shrink-0 bg-destructive/20 text-destructive-foreground text-xs text-center py-1.5">
            You are offline — messages will send when reconnected.
          </div>
        )}

        {/* Messages — scrollable */}
        <main
          ref={scrollerRef}
          className="flex-1 min-h-0 overflow-y-auto px-4 py-4"
        >
          <div className="mx-auto w-full max-w-3xl">
            {messages.length === 0 && (
              <div className="text-center mt-16">
                <div className="mx-auto anim-pulse-glow rounded-3xl w-fit">
                  <Logo size={72} className="rounded-3xl" />
                </div>
                <h1 className="mt-6 text-2xl font-bold text-grad">
                  Hi{userName ? `, ${userName}` : ""}! I'm Arslan's AI Assistant
                </h1>
                <p className="mt-2 text-sm text-muted-foreground">
                  Ask me anything about Arslan, or just chat.
                </p>
              </div>
            )}
            <div className="space-y-3">
              {messages.map((m, i) => (
                <MessageRow key={i} message={m} profilePic={profilePic} />
              ))}
              {sending && <TypingIndicator profilePic={profilePic} />}
              <div ref={endRef} />
            </div>
          </div>
        </main>

        {/* Input — fixed bottom */}
        <footer
          className="shrink-0 z-20 bg-background/85 backdrop-blur-xl border-t border-border/50 px-4 py-3"
          style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 0.75rem)" }}
        >
          <div className="mx-auto max-w-3xl flex items-end gap-2">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={blocked ? "Access restricted. Contact support." : "Ask anything..."}
              disabled={blocked}
              rows={1}
              className="flex-1 resize-none rounded-3xl glass px-4 py-3 text-sm outline-none focus:ring-2 ring-primary disabled:opacity-50 max-h-32"
            />
            <button
              onClick={handleSend}
              disabled={sending || !input.trim() || blocked}
              className="h-11 w-11 shrink-0 rounded-full grad-primary flex items-center justify-center text-white disabled:opacity-40 active:scale-95 transition glow"
              aria-label="Send"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </footer>
        <InstallPrompt />
      </div>
    </>
  );
}

function NamePopup({ onDone }: { onDone: (name: string | null) => void }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit() {
    const v = sanitizeName(name);
    if (v.length < 2) {
      setError("Please enter at least 2 characters.");
      return;
    }
    onDone(v);
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
      <div
        className="w-full max-w-sm rounded-2xl p-6 space-y-4 anim-msg-in"
        style={{
          background: "rgba(18,18,26,0.95)",
          border: "1px solid rgba(108,61,232,0.3)",
        }}
      >
        <div className="flex flex-col items-center gap-3">
          <Logo size={40} />
          <h2 className="text-2xl font-bold">What's your name?</h2>
          <p className="text-sm text-muted-foreground text-center">
            Let Arslan's assistant know who it's talking to
          </p>
        </div>
        <input
          autoFocus
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError(null);
          }}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="Enter your name..."
          maxLength={24}
          className="w-full rounded-xl glass px-4 py-3 text-sm outline-none focus:ring-2 ring-primary"
        />
        {error && <p className="text-xs text-destructive">{error}</p>}
        <button
          onClick={submit}
          className="w-full rounded-xl grad-primary text-white font-semibold py-3 text-sm active:scale-[0.98] transition"
        >
          Start Chatting →
        </button>
        <button
          onClick={() => onDone(null)}
          className="block mx-auto text-xs text-muted-foreground hover:text-foreground transition"
        >
          Skip for now
        </button>
      </div>
    </div>
  );
}

function MessageRow({ message, profilePic }: { message: Msg; profilePic: string | null }) {
  if (message.role === "system") {
    return (
      <div className="flex justify-center my-3">
        <span className="text-[10px] text-muted-foreground bg-muted/40 px-3 py-1 rounded-full">
          {message.content}
        </span>
      </div>
    );
  }
  if (message.role === "user") {
    return (
      <div className="flex justify-end anim-msg-in">
        <div className="max-w-[80%] grad-primary text-white px-4 py-2.5 rounded-2xl rounded-br-md text-sm whitespace-pre-wrap shadow-md">
          {message.content}
        </div>
      </div>
    );
  }
  const isAdmin = message.role === "admin";
  return (
    <div className="flex gap-2 anim-msg-in">
      <div className="shrink-0">
        {profilePic ? (
          <img src={profilePic} alt="" className="h-8 w-8 rounded-full object-cover" />
        ) : (
          <Logo size={32} />
        )}
      </div>
      <div className="max-w-[80%] min-w-0">
        {isAdmin && (
          <div className="text-[10px] mb-1 font-semibold text-admin">arslan9t9</div>
        )}
        <div
          className={`px-4 py-2.5 rounded-2xl rounded-bl-md text-sm whitespace-pre-wrap ${
            isAdmin
              ? "border border-admin/40 shadow-[0_0_16px_rgba(255,184,48,0.2)]"
              : "glass"
          }`}
          style={
            isAdmin ? { background: "rgba(255,184,48,0.18)" } : undefined
          }
        >
          {message.content}
        </div>
      </div>
    </div>
  );
}

function TypingIndicator({ profilePic }: { profilePic: string | null }) {
  return (
    <div className="flex gap-2 anim-msg-in">
      <div className="shrink-0">
        {profilePic ? (
          <img src={profilePic} alt="" className="h-8 w-8 rounded-full object-cover" />
        ) : (
          <Logo size={32} />
        )}
      </div>
      <div className="glass px-4 py-3 rounded-2xl rounded-bl-md flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-primary anim-dot" />
        <span className="h-2 w-2 rounded-full bg-primary anim-dot" style={{ animationDelay: "0.15s" }} />
        <span className="h-2 w-2 rounded-full bg-primary anim-dot" style={{ animationDelay: "0.3s" }} />
        <span className="text-[10px] text-muted-foreground ml-1">
          Arslan's Assistant is typing...
        </span>
      </div>
    </div>
  );
}
