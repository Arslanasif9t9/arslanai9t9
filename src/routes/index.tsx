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
  role: "user" | "assistant" | "admin";
  content: string;
  created_at?: string;
};

const STORAGE_KEY = "a9-chat-v1";
const GUEST_KEY = "a9-guest-id";
const SIX_HOURS = 6 * 60 * 60 * 1000;

function getGuestId() {
  if (typeof window === "undefined") return "Guest_0000";
  let id = localStorage.getItem(GUEST_KEY);
  if (!id) {
    id = `Guest_${Math.floor(1000 + Math.random() * 9000)}`;
    localStorage.setItem(GUEST_KEY, id);
  }
  return id;
}

function loadLocal(): { messages: Msg[]; lastAt: number } {
  if (typeof window === "undefined") return { messages: [], lastAt: 0 };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { messages: [], lastAt: 0 };
    const parsed = JSON.parse(raw) as { messages: Msg[]; lastAt: number };
    return parsed;
  } catch {
    return { messages: [], lastAt: 0 };
  }
}

function ChatPage() {
  const [showSplash, setShowSplash] = useState(true);
  const [guestId] = useState(getGuestId);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [online, setOnline] = useState(true);
  const [profilePic, setProfilePic] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);

  const sendFn = useServerFn(sendChatMessage);
  const loadFn = useServerFn(loadSessionMessages);

  // Load initial
  useEffect(() => {
    const local = loadLocal();
    let initial = local.messages.slice(-20);
    if (local.lastAt && Date.now() - local.lastAt > SIX_HOURS && initial.length > 0) {
      initial = [
        ...initial,
        { role: "assistant", content: "— New conversation started —" } as Msg,
      ];
      // Actually, reset to empty
      initial = [];
    }
    setMessages(initial);

    loadFn({ data: { guestId } })
      .then((r) => {
        setSessionId(r.sessionId);
        setBlocked(r.isBlocked);
      })
      .catch(() => {});

    supabase
      .from("admin_profile")
      .select("profile_picture_url")
      .limit(1)
      .single()
      .then(({ data }) => {
        if (data?.profile_picture_url) setProfilePic(data.profile_picture_url);
      });
  }, [guestId, loadFn]);

  // Realtime admin replies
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
          setMessages((prev) => [
            ...prev,
            { role: "admin", content: m.content, created_at: m.created_at },
          ]);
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
    if (typeof window === "undefined") return;
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ messages: messages.slice(-20), lastAt: Date.now() }),
    );
  }, [messages]);

  // Scroll
  useEffect(() => {
    scrollerRef.current?.scrollTo({ top: scrollerRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, sending]);

  async function handleSend() {
    const text = input.trim();
    if (!text || sending || blocked) return;
    setInput("");
    const next = [...messages, { role: "user" as const, content: text }];
    setMessages(next);
    setSending(true);
    try {
      const lastN = next.slice(-20).map((m) => ({ role: m.role, content: m.content }));
      const r = await sendFn({ data: { guestId, messages: lastN } });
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

  if (showSplash) return <Splash onDone={() => setShowSplash(false)} />;

  return (
    <div className="relative flex flex-col h-[100dvh] bg-background">
      {/* decorative orbs */}
      <div className="pointer-events-none absolute -top-32 -left-32 h-96 w-96 rounded-full bg-primary/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-accent/20 blur-3xl" />

      {/* Header */}
      <header className="sticky top-0 z-20 glass border-b border-border/50 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Logo size={32} />
          <div>
            <div className="text-sm font-bold text-grad leading-none">arslan9t9</div>
            <div className="text-[10px] text-muted-foreground mt-0.5">AI Assistant</div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <span className={`h-2 w-2 rounded-full ${online ? "bg-success" : "bg-muted-foreground"}`} />
          <span className="text-xs text-muted-foreground">{online ? "Online" : "Offline"}</span>
        </div>
      </header>

      {!online && (
        <div className="bg-destructive/20 text-destructive-foreground text-xs text-center py-1.5">
          You are offline — messages will send when reconnected.
        </div>
      )}

      {/* Messages */}
      <div ref={scrollerRef} className="flex-1 overflow-y-auto px-4 py-6 mx-auto w-full max-w-3xl">
        {messages.length === 0 && (
          <div className="text-center mt-16">
            <div className="mx-auto anim-pulse-glow rounded-3xl w-fit">
              <Logo size={72} className="rounded-3xl" />
            </div>
            <h1 className="mt-6 text-2xl font-bold text-grad">Hi, I'm Arslan's AI Assistant</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Ask me anything about Arslan, or just chat.
            </p>
            <div className="mt-4 text-[10px] text-muted-foreground/60">You · {guestId}</div>
          </div>
        )}
        <div className="space-y-3">
          {messages.map((m, i) => (
            <MessageRow key={i} message={m} profilePic={profilePic} />
          ))}
          {sending && <TypingIndicator profilePic={profilePic} />}
        </div>
      </div>

      {/* Input */}
      <div className="sticky bottom-0 z-20 px-4 py-3 bg-background/80 backdrop-blur-xl border-t border-border/50 pb-[env(safe-area-inset-bottom)]">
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
      </div>
      <InstallPrompt />
    </div>
  );
}

function MessageRow({ message, profilePic }: { message: Msg; profilePic: string | null }) {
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
      <div className="max-w-[80%]">
        {isAdmin && (
          <div className="text-[10px] mb-1 font-semibold text-admin">arslan9t9 Admin</div>
        )}
        <div
          className={`px-4 py-2.5 rounded-2xl rounded-bl-md text-sm whitespace-pre-wrap glass ${
            isAdmin ? "border-admin/40 shadow-[0_0_16px_rgba(255,184,48,0.2)]" : ""
          }`}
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
