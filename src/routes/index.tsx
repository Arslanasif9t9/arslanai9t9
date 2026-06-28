import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState, useCallback } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Logo } from "@/components/Logo";
import { Splash } from "@/components/Splash";
import { InstallPrompt } from "@/components/InstallPrompt";
import { sendChatMessage, loadSessionMessages } from "@/lib/chat.functions";
import { Send, Mic, MicOff, Phone, PhoneOff } from "lucide-react";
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
  return raw.replace(/[^a-zA-Z0-9_\- ]/g, "").trim().slice(0, 24);
}

function randomDigits() {
  return Math.floor(1000 + Math.random() * 9000);
}

// ============== Speech-to-text hook (Fix 7) ==============
function useSpeechInput(onTranscript: (t: string) => void) {
  const [listening, setListening] = useState(false);
  const recogRef = useRef<any>(null);

  const toggle = useCallback(() => {
    const SR =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      toast.error("Voice input not supported in this browser.");
      return;
    }
    if (listening) {
      try {
        recogRef.current?.stop();
      } catch {
        /* noop */
      }
      setListening(false);
      return;
    }
    const r = new SR();
    r.continuous = false;
    r.interimResults = true;
    r.lang = "en-US";
    r.onresult = (e: any) => {
      const transcript = Array.from(e.results as any[])
        .map((res: any) => res[0].transcript)
        .join("");
      onTranscript(transcript);
    };
    r.onend = () => setListening(false);
    r.onerror = () => {
      setListening(false);
      toast.error("Voice input error. Try again.");
    };
    recogRef.current = r;
    try {
      r.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  }, [listening, onTranscript]);

  return { listening, toggle };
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
  const [showCall, setShowCall] = useState(false);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const didInitialScroll = useRef(false);

  const sendFn = useServerFn(sendChatMessage);
  const loadFn = useServerFn(loadSessionMessages);

  const { listening, toggle: toggleVoice } = useSpeechInput((t) => setInput(t));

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
      /* ignore */
    }
  }, [guestId]);

  // Load session id + blocked + merge missed admin messages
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
              .map((m) => m.id ?? `${m.content}::${m.created_at ?? ""}`),
          );
          const toAdd = serverAdmin
            .filter(
              (m: { id: string; content: string; created_at: string }) =>
                !existing.has(m.id) &&
                !existing.has(`${m.content}::${m.created_at}`),
            )
            .map((m: { id: string; content: string; created_at: string }) => ({
              id: m.id,
              role: "admin" as const,
              content: m.content,
              created_at: m.created_at,
            }));
          if (toAdd.length === 0) return prev;
          return [...prev, ...toAdd];
        });
      })
      .catch(() => {});
  }, [guestId, loadFn]);

  // Realtime admin replies + blocked updates (Fix 2)
  useEffect(() => {
    if (!guestId) return;
    const resolvedSessionId = sessionId;
    const channel = supabase
      .channel(`guest-${guestId}-${Date.now()}`)
      .on(
        "postgres_changes",
        resolvedSessionId
          ? {
              event: "INSERT",
              schema: "public",
              table: "messages",
              filter: `session_id=eq.${resolvedSessionId}`,
            }
          : { event: "INSERT", schema: "public", table: "messages" },
        (payload) => {
          const m = payload.new as {
            role: string;
            content: string;
            created_at: string;
            id: string;
            session_id: string;
          };
          if (m.role !== "admin") return;
          if (resolvedSessionId && m.session_id !== resolvedSessionId) return;
          setMessages((prev) => {
            if (prev.some((x) => x.role === "admin" && x.id === m.id)) return prev;
            return [
              ...prev,
              { id: m.id, role: "admin", content: m.content, created_at: m.created_at },
            ];
          });
        },
      )
      .on(
        "postgres_changes",
        resolvedSessionId
          ? {
              event: "UPDATE",
              schema: "public",
              table: "chat_sessions",
              filter: `id=eq.${resolvedSessionId}`,
            }
          : { event: "UPDATE", schema: "public", table: "chat_sessions" },
        (payload) => {
          const s = payload.new as { id: string; is_blocked: boolean };
          if (resolvedSessionId && s.id !== resolvedSessionId) return;
          setBlocked(s.is_blocked);
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [guestId, sessionId]);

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

  // Auto-scroll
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
      {showCall && guestId && (
        <CallOverlay
          guestId={guestId}
          messages={messages}
          onClose={() => setShowCall(false)}
          onMessage={(role, content) =>
            setMessages((prev) => [...prev, { role, content }])
          }
          sendFn={sendFn}
        />
      )}

      <div
        className="fixed inset-0 flex flex-col bg-background"
        style={{ height: "100dvh", overflow: "hidden" }}
      >
        {/* decorative orbs — contained */}
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-primary/20 blur-3xl" />
          <div className="absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-accent/20 blur-3xl" />
        </div>

        {/* Header */}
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
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setShowCall(true)}
              className="h-8 w-8 rounded-full glass flex items-center justify-center text-muted-foreground hover:text-success transition active:scale-95"
              aria-label="Voice call"
            >
              <Phone className="h-4 w-4" />
            </button>
            <HiddenAdminTrigger online={online} />
          </div>
        </header>

        {!online && (
          <div className="shrink-0 bg-destructive/20 text-destructive-foreground text-xs text-center py-1.5">
            You are offline — messages will send when reconnected.
          </div>
        )}

        {/* Messages */}
        <main ref={scrollerRef} className="flex-1 min-h-0 overflow-y-auto px-4 py-4 relative z-10">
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
                <MessageRow key={m.id ?? i} message={m} profilePic={profilePic} />
              ))}
              {sending && <TypingIndicator profilePic={profilePic} />}
              <div ref={endRef} />
            </div>
          </div>
        </main>

        {/* Input */}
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
              onClick={toggleVoice}
              disabled={blocked}
              className={`h-11 w-11 shrink-0 rounded-full flex items-center justify-center transition active:scale-95 ${
                listening
                  ? "bg-destructive text-white anim-pulse-glow"
                  : "glass text-muted-foreground hover:text-foreground"
              }`}
              aria-label={listening ? "Stop recording" : "Voice input"}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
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

// ============== Fix 4: Hidden 7-tap admin trigger ==============
function HiddenAdminTrigger({ online }: { online: boolean }) {
  const tapCount = useRef(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function handleTap() {
    tapCount.current += 1;
    if (tapTimer.current) clearTimeout(tapTimer.current);
    tapTimer.current = setTimeout(() => {
      tapCount.current = 0;
    }, 2000);
    if (tapCount.current >= 7) {
      tapCount.current = 0;
      if (tapTimer.current) clearTimeout(tapTimer.current);
      window.location.href = "/admin9t9/login/1257";
    }
  }

  return (
    <div
      className="flex items-center gap-1.5 shrink-0 cursor-default select-none"
      onClick={handleTap}
    >
      <span
        className={`h-2 w-2 rounded-full ${online ? "bg-success" : "bg-muted-foreground"}`}
      />
      <span className="text-xs text-muted-foreground">{online ? "Online" : "Offline"}</span>
    </div>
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
          style={isAdmin ? { background: "rgba(255,184,48,0.18)" } : undefined}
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
        <span
          className="h-2 w-2 rounded-full bg-primary anim-dot"
          style={{ animationDelay: "0.15s" }}
        />
        <span
          className="h-2 w-2 rounded-full bg-primary anim-dot"
          style={{ animationDelay: "0.3s" }}
        />
        <span className="text-[10px] text-muted-foreground ml-1">typing…</span>
      </div>
    </div>
  );
}

// ============== Fix 8: Voice Call overlay ==============
type CallStatus = "ringing" | "connected" | "listening" | "speaking" | "thinking";

function CallOverlay({
  guestId,
  messages,
  onClose,
  onMessage,
  sendFn,
}: {
  guestId: string;
  messages: Msg[];
  onClose: () => void;
  onMessage: (role: "user" | "assistant", content: string) => void;
  sendFn: (args: { data: { guestId: string; messages: { role: any; content: string }[] } }) => Promise<any>;
}) {
  const [status, setStatus] = useState<CallStatus>("ringing");
  const [muted, setMuted] = useState(false);
  const recogRef = useRef<any>(null);
  const convoRef = useRef<Msg[]>(messages);
  const endedRef = useRef(false);
  const mutedRef = useRef(false);

  convoRef.current = messages;
  mutedRef.current = muted;

  const speak = useCallback(
    (text: string) =>
      new Promise<void>((resolve) => {
        if (!("speechSynthesis" in window)) return resolve();
        const u = new SpeechSynthesisUtterance(text);
        const voices = window.speechSynthesis.getVoices();
        const preferred =
          voices.find((v) => /en[-_]US/i.test(v.lang) && /female|natural|google/i.test(v.name)) ||
          voices.find((v) => /en[-_]US/i.test(v.lang)) ||
          voices.find((v) => /^en/i.test(v.lang));
        if (preferred) u.voice = preferred;
        u.rate = 1.0;
        u.pitch = 1.0;
        u.onend = () => resolve();
        u.onerror = () => resolve();
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(u);
      }),
    [],
  );

  const listenOnce = useCallback(
    () =>
      new Promise<string>((resolve) => {
        const SR =
          (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        if (!SR) return resolve("");
        const r = new SR();
        r.continuous = false;
        r.interimResults = false;
        r.lang = "en-US";
        let final = "";
        r.onresult = (e: any) => {
          final = Array.from(e.results as any[])
            .map((res: any) => res[0].transcript)
            .join("");
        };
        r.onend = () => resolve(final.trim());
        r.onerror = () => resolve("");
        recogRef.current = r;
        try {
          r.start();
        } catch {
          resolve("");
        }
      }),
    [],
  );

  // Main call loop
  useEffect(() => {
    let cancelled = false;
    async function run() {
      // Ring 2s
      await new Promise((r) => setTimeout(r, 2000));
      if (cancelled || endedRef.current) return;
      setStatus("connected");
      await speak("Hi, this is Arslan's assistant. How can I help?");
      if (cancelled || endedRef.current) return;

      while (!cancelled && !endedRef.current) {
        setStatus("listening");
        if (mutedRef.current) {
          await new Promise((r) => setTimeout(r, 500));
          continue;
        }
        const userText = await listenOnce();
        if (cancelled || endedRef.current) return;
        if (!userText) {
          continue;
        }
        onMessage("user", userText);
        setStatus("thinking");
        try {
          const payload = [
            ...convoRef.current
              .filter((m) => m.role !== "system")
              .slice(-18)
              .map((m) => ({
                role: m.role as "user" | "assistant" | "admin",
                content: m.content,
              })),
            { role: "user" as const, content: userText },
          ];
          const r = await sendFn({ data: { guestId, messages: payload } });
          if (cancelled || endedRef.current) return;
          if ("error" in r) {
            await speak("Sorry, I'm temporarily unavailable.");
            continue;
          }
          onMessage("assistant", r.reply);
          setStatus("speaking");
          await speak(r.reply);
        } catch {
          await speak("Sorry, network error.");
        }
      }
    }
    run();
    return () => {
      cancelled = true;
      endedRef.current = true;
      try {
        recogRef.current?.stop();
      } catch {
        /* noop */
      }
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function endCall() {
    endedRef.current = true;
    try {
      recogRef.current?.stop();
    } catch {
      /* noop */
    }
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    onClose();
  }

  const statusText =
    status === "ringing"
      ? "Ringing…"
      : status === "connected"
        ? "Connected"
        : status === "listening"
          ? "Listening…"
          : status === "thinking"
            ? "Thinking…"
            : "Assistant speaking…";

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col items-center justify-between p-8 text-white"
      style={{
        background:
          "radial-gradient(circle at 30% 20%, rgba(108,61,232,0.35), transparent 60%), radial-gradient(circle at 70% 80%, rgba(255,184,48,0.25), transparent 60%), #07070b",
        animation: "fadeIn 0.3s ease",
      }}
    >
      <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden>
        <div className="absolute top-1/4 left-1/4 h-72 w-72 rounded-full bg-primary/20 blur-3xl animate-pulse" />
        <div className="absolute bottom-1/4 right-1/4 h-72 w-72 rounded-full bg-accent/20 blur-3xl animate-pulse" />
      </div>

      <div className="relative z-10 pt-12 text-center">
        <div className="text-sm uppercase tracking-widest text-white/60">Voice Call</div>
        <div className="mt-1 text-lg font-semibold">arslan9t9 Assistant</div>
      </div>

      <div className="relative z-10 flex flex-col items-center gap-6">
        <div className="relative">
          <div className="absolute inset-0 rounded-full bg-primary/30 blur-2xl animate-ping" />
          <div className="relative anim-pulse-glow rounded-3xl">
            <Logo size={120} className="rounded-3xl" />
          </div>
          {status === "speaking" && (
            <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 flex items-end gap-1">
              {[0, 1, 2, 3, 4].map((i) => (
                <span
                  key={i}
                  className="w-1.5 bg-primary rounded-full anim-dot"
                  style={{ height: 12 + (i % 3) * 8, animationDelay: `${i * 0.1}s` }}
                />
              ))}
            </div>
          )}
        </div>
        <div className="text-base font-medium text-white/90">{statusText}</div>
      </div>

      <div className="relative z-10 flex items-center gap-6 pb-8">
        <button
          onClick={() => setMuted((m) => !m)}
          className={`h-14 w-14 rounded-full flex items-center justify-center transition active:scale-95 ${
            muted ? "bg-white/20" : "bg-white/10 hover:bg-white/20"
          }`}
          aria-label={muted ? "Unmute" : "Mute"}
        >
          {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
        </button>
        <button
          onClick={endCall}
          className="h-16 w-16 rounded-full flex items-center justify-center bg-destructive hover:bg-destructive/90 active:scale-95 transition shadow-lg"
          aria-label="End call"
        >
          <PhoneOff className="h-6 w-6" />
        </button>
      </div>
    </div>
  );
}
