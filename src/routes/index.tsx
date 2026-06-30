import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Logo } from "@/components/Logo";
import { Splash } from "@/components/Splash";
import { InstallPrompt } from "@/components/InstallPrompt";
import {
  sendChatMessage, loadSessionMessages, transcribeAudio, getChatSettings,
  getCallVoiceKey, speakViaElevenLabs,
} from "@/lib/chat.functions";
import { getUserProfile, saveUserProfile, uploadUserAvatar, submitFeedback } from "@/lib/user.functions";
import {
  Send, Mic, Phone, PhoneOff, X, User as UserIcon, Download,
  ArrowDown, ThumbsUp, ThumbsDown, Copy,
} from "lucide-react";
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

type FmtConfig = {
  enabled: boolean; bold: boolean; italic: boolean; code: boolean;
  inline_code: boolean; headings: boolean; bullets: boolean;
  numbered: boolean; copy_button: boolean; enable_run_button: boolean;
};

const DEFAULT_FMT: FmtConfig = {
  enabled: true, bold: true, italic: true, code: true,
  inline_code: true, headings: true, bullets: true,
  numbered: true, copy_button: true, enable_run_button: false,
};

const GUEST_KEY = "a9-guest-id";
const NAME_KEY = "a9-user-name";
const NAME_ASKED_KEY = "a9-name-asked";
const MAX_LOCAL = 100;
const SIX_HOURS = 6 * 60 * 60 * 1000;

const storageKey = (g: string) => `chat_history_${g}`;
const sanitizeName = (r: string) => r.replace(/[^a-zA-Z0-9_\- ]/g, "").trim().slice(0, 24);
const randomDigits = () => Math.floor(1000 + Math.random() * 9000);

// ---------- markdown ----------
function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function looksLikeHtml(s: string): boolean {
  const t = s.trim().toLowerCase();
  return t.includes("<!doctype") || t.includes("<html") || /^<\w/.test(t);
}

function renderMarkdown(text: string, cfg: FmtConfig): string {
  if (!cfg.enabled) return escapeHtml(text).replace(/\n/g, "<br/>");
  // capture raw code blocks BEFORE escaping
  const blocks: string[] = [];
  let t = text.replace(/```([\s\S]*?)```/g, (_m, code) => {
    const idx = blocks.length;
    blocks.push(code);
    return `\u0000BLOCK${idx}\u0000`;
  });
  t = escapeHtml(t);
  if (cfg.bold) t = t.replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>");
  if (cfg.bold) t = t.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  if (cfg.italic) t = t.replace(/(^|[^*])\*(?!\s)([^*\n]+?)\*(?!\*)/g, "$1<em>$2</em>");
  if (cfg.inline_code) t = t.replace(/`([^`\n]+)`/g, '<code class="bg-white/10 px-1.5 py-0.5 rounded text-[0.85em] font-mono">$1</code>');
  if (cfg.headings) {
    t = t.replace(/^### (.+)$/gm, '<h3 class="font-bold text-base mt-3 mb-1">$1</h3>');
    t = t.replace(/^## (.+)$/gm, '<h2 class="font-bold text-lg mt-3 mb-1">$1</h2>');
    t = t.replace(/^# (.+)$/gm, '<h1 class="font-bold text-xl mt-3 mb-1">$1</h1>');
  }
  if (cfg.bullets) t = t.replace(/^[-*] (.+)$/gm, '<li class="ml-4 list-disc">$1</li>');
  if (cfg.numbered) t = t.replace(/^\d+\. (.+)$/gm, '<li class="ml-4 list-decimal">$1</li>');
  t = t.replace(/\n/g, "<br/>");
  if (cfg.code) {
    t = t.replace(/\u0000BLOCK(\d+)\u0000/g, (_m, i) => {
      const raw = blocks[parseInt(i)];
      const escaped = escapeHtml(raw);
      const copy = cfg.copy_button
        ? `<button data-copy class="text-[10px] px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20">copy</button>`
        : "";
      const run = cfg.enable_run_button && looksLikeHtml(raw)
        ? `<button data-run-code="${btoa(unescape(encodeURIComponent(raw)))}" class="text-[10px] px-1.5 py-0.5 rounded bg-primary/30 hover:bg-primary/50">run</button>`
        : "";
      const actions = (copy || run)
        ? `<div class="absolute top-1.5 right-1.5 flex gap-1">${copy}${run}</div>`
        : "";
      return `<pre class="bg-black/40 p-3 rounded-lg text-xs font-mono overflow-x-auto my-2 relative">${actions}<code>${escaped}</code></pre>`;
    });
  }
  return t;
}

function extractImageUrls(text: string): string[] {
  const m1 = text.match(/https?:\/\/\S+\.(?:jpg|jpeg|png|webp|gif)(?:\?\S*)?/gi) ?? [];
  const m2 = text.match(/\/api\/public\/img\/\S+/gi) ?? [];
  return [...m1, ...m2];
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
  const [fmt, setFmt] = useState<FmtConfig>(DEFAULT_FMT);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [showCall, setShowCall] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [userAvatar, setUserAvatar] = useState<string | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [runCode, setRunCode] = useState<string | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const didInitialScroll = useRef(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const sendFn = useServerFn(sendChatMessage);
  const loadFn = useServerFn(loadSessionMessages);
  const transcribeFn = useServerFn(transcribeAudio);
  const settingsFn = useServerFn(getChatSettings);
  const getProfileFn = useServerFn(getUserProfile);

  // Bootstrap identity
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
    settingsFn({}).then((s: any) => {
      if (s?.profile_picture_url) setProfilePic(s.profile_picture_url);
      if (s?.formatting_config) setFmt({ ...DEFAULT_FMT, ...s.formatting_config });
    });
  }, [settingsFn]);

  // Load user profile (avatar)
  useEffect(() => {
    if (!guestId) return;
    getProfileFn({ data: { guestId } }).then((p: any) => {
      if (p?.avatar_url) setUserAvatar(p.avatar_url);
      if (p?.name && !userName) setUserName(p.name);
    }).catch(() => {});
  }, [guestId, getProfileFn, userName]);

  // Load local history
  useEffect(() => {
    if (!guestId) return;
    try {
      const raw = localStorage.getItem(storageKey(guestId));
      if (!raw) return;
      const parsed = JSON.parse(raw) as { messages: Msg[]; lastAt: number };
      if (Date.now() - parsed.lastAt > SIX_HOURS && parsed.messages.length > 0) {
        const fresh: Msg[] = [{ role: "system", content: "— New conversation started —" }];
        setMessages(fresh);
        localStorage.setItem(storageKey(guestId), JSON.stringify({ messages: fresh, lastAt: Date.now() }));
      } else {
        setMessages(parsed.messages.slice(-MAX_LOCAL));
      }
    } catch {}
  }, [guestId]);

  // Load session id + merge admin msgs
  useEffect(() => {
    if (!guestId) return;
    loadFn({ data: { guestId } })
      .then((r) => {
        setSessionId(r.sessionId);
        setBlocked(r.isBlocked);
        const serverAdmin = (r.messages ?? []).filter((m: { role: string }) => m.role === "admin");
        if (serverAdmin.length === 0) return;
        setMessages((prev) => {
          const existing = new Set(prev.filter((m) => m.role === "admin").map((m) => m.id ?? `${m.content}::${m.created_at ?? ""}`));
          const toAdd = serverAdmin
            .filter((m: any) => !existing.has(m.id) && !existing.has(`${m.content}::${m.created_at}`))
            .map((m: any) => ({ id: m.id, role: "admin" as const, content: m.content, created_at: m.created_at }));
          if (toAdd.length === 0) return prev;
          return [...prev, ...toAdd];
        });
      })
      .catch(() => {});
  }, [guestId, loadFn]);

  // Realtime: admin messages + blocked + AI toggle
  useEffect(() => {
    if (!guestId) return;
    const rs = sessionId;
    const channel = supabase
      .channel(`guest-${guestId}-${Date.now()}`)
      .on("postgres_changes",
        rs ? { event: "INSERT", schema: "public", table: "messages", filter: `session_id=eq.${rs}` }
           : { event: "INSERT", schema: "public", table: "messages" },
        (payload) => {
          const m = payload.new as any;
          if (m.role !== "admin") return;
          if (rs && m.session_id !== rs) return;
          setMessages((prev) => {
            if (prev.some((x) => x.role === "admin" && x.id === m.id)) return prev;
            return [...prev, { id: m.id, role: "admin", content: m.content, created_at: m.created_at }];
          });
        })
      .on("postgres_changes",
        rs ? { event: "UPDATE", schema: "public", table: "chat_sessions", filter: `id=eq.${rs}` }
           : { event: "UPDATE", schema: "public", table: "chat_sessions" },
        (payload) => {
          const s = payload.new as any;
          if (rs && s.id !== rs) return;
          setBlocked(s.is_blocked);
        })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [guestId, sessionId]);

  // Online state
  useEffect(() => {
    const u = () => setOnline(navigator.onLine);
    u();
    window.addEventListener("online", u);
    window.addEventListener("offline", u);
    return () => { window.removeEventListener("online", u); window.removeEventListener("offline", u); };
  }, []);

  // Persist local
  useEffect(() => {
    if (!guestId) return;
    localStorage.setItem(storageKey(guestId), JSON.stringify({ messages: messages.slice(-MAX_LOCAL), lastAt: Date.now() }));
  }, [messages, guestId]);

  // Auto-scroll
  useEffect(() => {
    if (showSplash || needName) return;
    if (!didInitialScroll.current) {
      didInitialScroll.current = true;
      requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: "instant" as ScrollBehavior }));
    } else {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, sending, showSplash, needName]);

  // Scroll-to-bottom button visibility
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const handler = () => {
      const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
      setShowScrollBottom(dist > 200);
    };
    el.addEventListener("scroll", handler);
    return () => el.removeEventListener("scroll", handler);
  }, [messages]);

  // Copy buttons on code blocks (event delegation)
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const onClick = (e: Event) => {
      const t = (e.target as HTMLElement).closest("button") as HTMLButtonElement | null;
      if (!t) return;
      if (t.hasAttribute("data-copy")) {
        const code = t.closest("pre")?.querySelector("code")?.textContent ?? "";
        navigator.clipboard.writeText(code).then(() => toast.success("Copied"));
        return;
      }
      const runEnc = t.getAttribute("data-run-code");
      if (runEnc) {
        try {
          const decoded = decodeURIComponent(escape(atob(runEnc)));
          setRunCode(decoded);
        } catch { toast.error("Failed to load preview"); }
      }
    };
    el.addEventListener("click", onClick);
    return () => el.removeEventListener("click", onClick);
  }, []);

  async function handleSend(textOverride?: string) {
    const text = (textOverride ?? input).trim();
    if (!text || sending || blocked || !guestId) return;
    if (!textOverride) setInput("");
    const next: Msg[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setSending(true);
    try {
      const payloadMsgs = next.filter((m) => m.role !== "system").slice(-20).map((m) => ({
        role: m.role as "user" | "assistant" | "admin",
        content: m.content,
      }));
      const r = await sendFn({ data: { guestId, messages: payloadMsgs } });
      if ("error" in r) {
        if (r.error === "blocked") setBlocked(true);
        else toast.error("Assistant temporarily unavailable.");
      } else if ((r as any).aiDisabled) {
        // silent: admin took over
      } else if (r.reply) {
        setMessages((m) => [...m, { role: "assistant", content: r.reply as string }]);
      }
    } catch {
      toast.error("Network error.");
    } finally {
      setSending(false);
    }
  }

  function commitName(name: string | null) {
    const digits = randomDigits();
    const id = name ? `${name.replace(/\s+/g, "")}_${digits}` : `Guest_${digits}`;
    if (name) { localStorage.setItem(NAME_KEY, name); setUserName(name); }
    localStorage.setItem(GUEST_KEY, id);
    localStorage.setItem(NAME_ASKED_KEY, "1");
    setGuestId(id);
    setNeedName(false);
  }

  // Voice recording
  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4";
      const rec = new MediaRecorder(stream, { mimeType: mime });
      chunksRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mime });
        if (blob.size < 1000) { setTranscribing(false); return; }
        setTranscribing(true);
        try {
          const b64 = await blobToBase64(blob);
          const r = await transcribeFn({ data: { audioBase64: b64, mimeType: mime } });
          if (r.text) await handleSend(r.text);
          else toast.error("Couldn't transcribe.");
        } catch {
          toast.error("Transcription failed.");
        } finally {
          setTranscribing(false);
        }
      };
      rec.start();
      recorderRef.current = rec;
      setRecording(true);
    } catch {
      toast.error("Microphone permission denied.");
    }
  }
  function stopRecording() {
    const r = recorderRef.current;
    if (r && r.state !== "inactive") r.stop();
    setRecording(false);
  }

  function exportChat() {
    const lines = messages.filter((m) => m.role !== "system").map((m) => {
      const t = m.created_at ? new Date(m.created_at).toLocaleString() : "";
      return `[${t}] ${m.role.toUpperCase()}: ${m.content}`;
    });
    const blob = new Blob([lines.join("\n\n")], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `chat-${guestId}-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      {showSplash && <Splash onDone={() => setShowSplash(false)} />}
      {!showSplash && needName && <NamePopup onDone={commitName} />}
      {!showSplash && !needName && guestId && (
        <NotificationManager guestId={guestId} />
      )}
      {showCall && guestId && (
        <CallOverlay
          guestId={guestId}
          messages={messages}
          onClose={() => setShowCall(false)}
          onMessage={(role, content) => setMessages((prev) => [...prev, { role, content }])}
          sendFn={sendFn}
        />
      )}
      {showProfile && guestId && (
        <UserProfileSheet guestId={guestId} onClose={() => setShowProfile(false)}
          onUpdated={(p) => { if (p.avatar_url) setUserAvatar(p.avatar_url); if (p.name) setUserName(p.name); }} />
      )}
      {runCode !== null && <RunPreviewModal code={runCode} onClose={() => setRunCode(null)} />}

      <div className="fixed inset-0 flex flex-col bg-background" style={{ height: "100dvh", overflow: "hidden" }}>
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-primary/20 blur-3xl" />
          <div className="absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-accent/20 blur-3xl" />
        </div>

        <header className="shrink-0 z-20 glass border-b border-border/50 px-3 py-3 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5">
          <button onClick={() => setShowProfile(true)}
            className="h-9 w-9 rounded-full overflow-hidden grad-primary flex items-center justify-center text-white text-xs font-bold active:scale-95 transition"
            aria-label="Your profile">
            {userAvatar ? <img src={userAvatar} alt="" className="h-full w-full object-cover" /> : (userName?.[0]?.toUpperCase() ?? <UserIcon className="h-4 w-4" />)}
          </button>
          <div className="min-w-0 flex items-center gap-2">
            <Logo size={28} className="shrink-0 hidden sm:block" />
            <div className="min-w-0">
              <div className="text-sm font-bold text-grad leading-none truncate">
                {userName ? `Hi, ${userName} 👋` : "arslan9t9"}
              </div>
              <div className="text-[10px] text-muted-foreground mt-0.5">AI Assistant</div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button onClick={exportChat} disabled={messages.length === 0}
              className="h-8 w-8 rounded-full glass flex items-center justify-center text-muted-foreground hover:text-foreground transition active:scale-95 disabled:opacity-40"
              aria-label="Download chat">
              <Download className="h-3.5 w-3.5" />
            </button>
            <button onClick={() => setShowCall(true)}
              className="h-8 w-8 rounded-full glass flex items-center justify-center text-muted-foreground hover:text-success transition active:scale-95"
              aria-label="Voice call">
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
                <p className="mt-2 text-sm text-muted-foreground">Ask me anything about Arslan, or just chat.</p>
              </div>
            )}
            <div className="space-y-3">
              {messages.map((m, i) => (
                <MessageRow key={m.id ?? i} message={m} profilePic={profilePic} fmt={fmt} guestId={guestId} />
              ))}
              {sending && <TypingIndicator profilePic={profilePic} />}
              <div ref={endRef} />
            </div>
          </div>
        </main>

        {showScrollBottom && (
          <button onClick={() => endRef.current?.scrollIntoView({ behavior: "smooth" })}
            className="absolute bottom-24 right-4 z-20 h-10 w-10 rounded-full grad-primary text-white flex items-center justify-center shadow-lg active:scale-95 transition"
            aria-label="Scroll to bottom">
            <ArrowDown className="h-4 w-4" />
          </button>
        )}

        {recording && (
          <div className="shrink-0 z-20 bg-destructive/20 text-destructive text-xs text-center py-1.5 anim-pulse-glow">
            🔴 Recording... release to send
          </div>
        )}
        {transcribing && (
          <div className="shrink-0 z-20 bg-primary/15 text-primary text-xs text-center py-1.5">
            Transcribing...
          </div>
        )}

        <footer className="shrink-0 z-20 bg-background/85 backdrop-blur-xl border-t border-border/50 px-4 py-3"
          style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 0.75rem)" }}>
          <div className="mx-auto max-w-3xl flex items-end gap-2">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
              placeholder={blocked ? "Access restricted." : "Ask anything..."}
              disabled={blocked}
              rows={1}
              className="flex-1 resize-none rounded-3xl glass px-4 py-3 text-sm outline-none focus:ring-2 ring-primary disabled:opacity-50 max-h-32"
            />
            <button
              onPointerDown={(e) => { e.preventDefault(); startRecording(); }}
              onPointerUp={stopRecording}
              onPointerLeave={() => { if (recording) stopRecording(); }}
              onContextMenu={(e) => e.preventDefault()}
              disabled={blocked || transcribing}
              className={`h-11 w-11 shrink-0 rounded-full flex items-center justify-center transition active:scale-95 select-none ${
                recording ? "bg-destructive text-white anim-pulse-glow" : "glass text-muted-foreground hover:text-foreground"
              }`}
              aria-label="Hold to speak"
              title="Hold to speak"
            >
              <Mic className="h-4 w-4" />
            </button>
            <button
              onClick={() => handleSend()}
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

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const s = (r.result as string).split(",")[1] ?? "";
      resolve(s);
    };
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

// ============== 7-tap admin trigger (Fix A: 5s) ==============
function HiddenAdminTrigger({ online }: { online: boolean }) {
  const tapCount = useRef(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function handleTap() {
    tapCount.current += 1;
    if (tapTimer.current) clearTimeout(tapTimer.current);
    tapTimer.current = setTimeout(() => { tapCount.current = 0; }, 5000);
    if (tapCount.current >= 7) {
      tapCount.current = 0;
      if (tapTimer.current) clearTimeout(tapTimer.current);
      window.location.href = "/admin9t9/login/1257";
    }
  }
  return (
    <div className="flex items-center gap-1.5 shrink-0 cursor-default select-none" onClick={handleTap}>
      <span className={`h-2 w-2 rounded-full ${online ? "bg-success" : "bg-muted-foreground"}`} />
      <span className="text-xs text-muted-foreground">{online ? "Online" : "Offline"}</span>
    </div>
  );
}

function NamePopup({ onDone }: { onDone: (name: string | null) => void }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  function submit() {
    const v = sanitizeName(name);
    if (v.length < 2) { setError("Please enter at least 2 characters."); return; }
    onDone(v);
  }
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
      <div className="w-full max-w-sm rounded-2xl p-6 space-y-4 anim-msg-in"
        style={{ background: "rgba(18,18,26,0.95)", border: "1px solid rgba(108,61,232,0.3)" }}>
        <div className="flex flex-col items-center gap-3">
          <Logo size={40} />
          <h2 className="text-2xl font-bold">What's your name?</h2>
          <p className="text-sm text-muted-foreground text-center">Let Arslan's assistant know who it's talking to</p>
        </div>
        <input autoFocus value={name}
          onChange={(e) => { setName(e.target.value); if (error) setError(null); }}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="Enter your name..." maxLength={24}
          className="w-full rounded-xl glass px-4 py-3 text-sm outline-none focus:ring-2 ring-primary" />
        {error && <p className="text-xs text-destructive">{error}</p>}
        <button onClick={submit} className="w-full rounded-xl grad-primary text-white font-semibold py-3 text-sm active:scale-[0.98] transition">
          Start Chatting →
        </button>
        <button onClick={() => onDone(null)} className="block mx-auto text-xs text-muted-foreground hover:text-foreground transition">
          Skip for now
        </button>
      </div>
    </div>
  );
}

function MessageRow({ message, profilePic, fmt, guestId }: { message: Msg; profilePic: string | null; fmt: FmtConfig; guestId: string | null }) {
  if (message.role === "system") {
    return (
      <div className="flex justify-center my-3">
        <span className="text-[10px] text-muted-foreground bg-muted/40 px-3 py-1 rounded-full">{message.content}</span>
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
  const images = extractImageUrls(message.content);
  const html = useMemo(() => renderMarkdown(message.content, fmt), [message.content, fmt]);
  return (
    <div className="flex gap-2 anim-msg-in">
      <div className="shrink-0">
        {profilePic ? <img src={profilePic} alt="" className="h-8 w-8 rounded-full object-cover" /> : <Logo size={32} />}
      </div>
      <div className="max-w-[80%] min-w-0">
        {isAdmin && <div className="text-[10px] mb-1 font-semibold text-admin">arslan9t9</div>}
        <div
          className={`px-4 py-2.5 rounded-2xl rounded-bl-md text-sm break-words ${
            isAdmin ? "border border-admin/40 shadow-[0_0_16px_rgba(255,184,48,0.2)]" : "glass"
          }`}
          style={isAdmin ? { background: "rgba(255,184,48,0.18)" } : undefined}
          dangerouslySetInnerHTML={{ __html: html }}
        />
        {images.length > 0 && (
          <div className="mt-2 grid gap-2">
            {images.map((u, i) => (
              <a key={i} href={u} target="_blank" rel="noreferrer" className="block">
                <img src={u} alt="" className="rounded-xl max-h-[200px] object-cover" />
              </a>
            ))}
          </div>
        )}
        {!isAdmin && message.id && guestId && <FeedbackButtons messageId={message.id} guestId={guestId} content={message.content} />}
        {isAdmin && message.id && guestId && <ReactionRow messageId={message.id} />}
      </div>
    </div>
  );
}

function FeedbackButtons({ messageId, guestId, content }: { messageId: string; guestId: string; content: string }) {
  const [vote, setVote] = useState<null | boolean>(null);
  const fbFn = useServerFn(submitFeedback);
  async function send(isPositive: boolean) {
    setVote(isPositive);
    try { await fbFn({ data: { messageId, guestId, isPositive } }); } catch {}
  }
  return (
    <div className="flex items-center gap-1.5 mt-1.5 opacity-60 hover:opacity-100 transition">
      <button onClick={() => send(true)} className={`p-1 rounded ${vote === true ? "text-success" : "text-muted-foreground hover:text-foreground"}`} aria-label="Helpful">
        <ThumbsUp className="h-3 w-3" />
      </button>
      <button onClick={() => send(false)} className={`p-1 rounded ${vote === false ? "text-destructive" : "text-muted-foreground hover:text-foreground"}`} aria-label="Not helpful">
        <ThumbsDown className="h-3 w-3" />
      </button>
      <button
        onClick={() => { navigator.clipboard.writeText(content).then(() => toast.success("Copied")); }}
        className="p-1 rounded text-muted-foreground hover:text-foreground" aria-label="Copy">
        <Copy className="h-3 w-3" />
      </button>
      <ReactionRow messageId={messageId} />
    </div>
  );
}

const REACTIONS = ["👍", "❤️", "😂", "😮"];
function ReactionRow({ messageId }: { messageId: string }) {
  const key = `react_${messageId}`;
  const [picked, setPicked] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return localStorage.getItem(key);
  });
  function pick(r: string) {
    const next = picked === r ? null : r;
    setPicked(next);
    if (next) localStorage.setItem(key, next); else localStorage.removeItem(key);
  }
  return (
    <div className="inline-flex items-center gap-0.5 ml-1">
      {REACTIONS.map((r) => (
        <button key={r} onClick={() => pick(r)}
          className={`text-xs leading-none p-0.5 rounded transition ${picked === r ? "bg-primary/20 scale-110" : "opacity-50 hover:opacity-100"}`}>
          {r}
        </button>
      ))}
    </div>
  );
}

function TypingIndicator({ profilePic }: { profilePic: string | null }) {
  return (
    <div className="flex gap-2 anim-msg-in">
      <div className="shrink-0">
        {profilePic ? <img src={profilePic} alt="" className="h-8 w-8 rounded-full object-cover" /> : <Logo size={32} />}
      </div>
      <div className="glass px-4 py-3 rounded-2xl rounded-bl-md flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-primary anim-dot" />
        <span className="h-2 w-2 rounded-full bg-primary anim-dot" style={{ animationDelay: "0.15s" }} />
        <span className="h-2 w-2 rounded-full bg-primary anim-dot" style={{ animationDelay: "0.3s" }} />
        <span className="text-[10px] text-muted-foreground ml-1">typing…</span>
      </div>
    </div>
  );
}

// ============== Notification Manager ==============
type Notif = {
  id: string; title: string; message: string; icon: string; style: string;
  delay_seconds: number; frequency: string; target_guest: string | null;
  auto_dismiss: boolean; auto_dismiss_seconds: number;
};

function NotificationManager({ guestId }: { guestId: string }) {
  const [queue, setQueue] = useState<Notif[]>([]);
  const [current, setCurrent] = useState<Notif | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("app_notifications" as any)
        .select("*")
        .eq("is_active", true)
        .order("created_at", { ascending: false });
      if (cancelled || !data) return;
      const eligible = (data as unknown as Notif[]).filter((n) => {
        if (n.target_guest && n.target_guest !== guestId) return false;
        return canShow(n, guestId);
      });
      setQueue(eligible);
    })();
    return () => { cancelled = true; };
  }, [guestId]);

  useEffect(() => {
    if (current || queue.length === 0) return;
    const next = queue[0];
    const t = setTimeout(() => {
      setCurrent(next);
      setQueue((q) => q.slice(1));
      markShown(next, guestId);
    }, Math.max(0, next.delay_seconds * 1000));
    return () => clearTimeout(t);
  }, [queue, current, guestId]);

  useEffect(() => {
    if (!current || !current.auto_dismiss) return;
    const t = setTimeout(() => setCurrent(null), current.auto_dismiss_seconds * 1000);
    return () => clearTimeout(t);
  }, [current]);

  if (!current) return null;
  return <NotificationPopup notif={current} onClose={() => setCurrent(null)} />;
}

function canShow(n: Notif, guestId: string): boolean {
  const k = `notif_seen_${n.id}_${guestId}`;
  const v = typeof window === "undefined" ? null : localStorage.getItem(k);
  const sessK = `notif_session_${n.id}`;
  switch (n.frequency) {
    case "every_visit": return true;
    case "once_session": return !sessionStorage.getItem(sessK);
    case "once_ever": return !v;
    case "once_day": {
      if (!v) return true;
      return Date.now() - parseInt(v) > 24 * 60 * 60 * 1000;
    }
    default: return true;
  }
}
function markShown(n: Notif, guestId: string) {
  if (typeof window === "undefined") return;
  const k = `notif_seen_${n.id}_${guestId}`;
  const sessK = `notif_session_${n.id}`;
  localStorage.setItem(k, String(Date.now()));
  sessionStorage.setItem(sessK, "1");
}

function NotificationPopup({ notif, onClose }: { notif: Notif; onClose: () => void }) {
  const styleMap: Record<string, string> = {
    glass: "glass border-border",
    purple: "border-primary/50 text-white",
    amber: "border-admin/60 text-white",
    red: "border-destructive/60 text-white",
  };
  const bgMap: Record<string, string> = {
    glass: "",
    purple: "linear-gradient(135deg, rgba(108,61,232,0.95), rgba(70,40,180,0.95))",
    amber: "linear-gradient(135deg, rgba(255,184,48,0.95), rgba(220,140,20,0.95))",
    red: "linear-gradient(135deg, rgba(232,61,61,0.95), rgba(180,40,40,0.95))",
  };
  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm anim-msg-in">
      <div
        className={`w-full max-w-sm rounded-2xl p-5 space-y-3 border ${styleMap[notif.style] ?? styleMap.glass}`}
        style={bgMap[notif.style] ? { background: bgMap[notif.style] } : undefined}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="text-4xl">{notif.icon}</div>
          <button onClick={onClose} className="p-1 rounded-full hover:bg-white/10"><X className="h-4 w-4" /></button>
        </div>
        <h3 className="font-bold text-lg">{notif.title}</h3>
        <p className="text-sm opacity-90 whitespace-pre-wrap">{notif.message}</p>
        <button onClick={onClose}
          className="w-full rounded-xl bg-white/15 hover:bg-white/25 text-sm font-medium py-2.5 transition">
          Got it
        </button>
      </div>
    </div>
  );
}

// ============== User Profile Sheet ==============
function UserProfileSheet({ guestId, onClose, onUpdated }: { guestId: string; onClose: () => void; onUpdated: (p: any) => void }) {
  const getFn = useServerFn(getUserProfile);
  const saveFn = useServerFn(saveUserProfile);
  const upFn = useServerFn(uploadUserAvatar);
  const [form, setForm] = useState<any>({ name: "", bio: "", avatar_url: null, age: "", location: "", interests: [] });
  const [interestInput, setInterestInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getFn({ data: { guestId } }).then((p: any) => {
      if (p) setForm({
        name: p.name ?? "", bio: p.bio ?? "", avatar_url: p.avatar_url ?? null,
        age: p.age ?? "", location: p.location ?? "",
        interests: Array.isArray(p.interests) ? p.interests : [],
      });
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [guestId, getFn]);

  async function handleAvatar(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const r = await upFn({ data: { guestId, filename: f.name, dataUrl: reader.result as string } });
        setForm((s: any) => ({ ...s, avatar_url: r.url }));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Upload failed");
      }
    };
    reader.readAsDataURL(f);
  }

  async function save() {
    setSaving(true);
    try {
      await saveFn({ data: { guestId, ...form } });
      toast.success("Profile saved");
      onUpdated(form);
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[88] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-md" onClick={onClose}>
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl glass border border-border p-5 space-y-3 anim-msg-in max-h-[90dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 1.25rem)" }}>
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-lg">Your Profile</h2>
          <button onClick={onClose} className="p-1"><X className="h-5 w-5" /></button>
        </div>
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading...</p>
        ) : (
          <>
            <div className="flex justify-center">
              <label className="cursor-pointer">
                <div className="h-24 w-24 rounded-full overflow-hidden grad-primary flex items-center justify-center text-white font-bold text-2xl">
                  {form.avatar_url
                    ? <img src={form.avatar_url} alt="" className="h-full w-full object-cover" />
                    : (form.name?.[0]?.toUpperCase() ?? <UserIcon className="h-8 w-8" />)}
                </div>
                <input type="file" accept="image/*" className="hidden" onChange={handleAvatar} />
                <p className="text-xs text-center text-primary mt-2">Tap to change</p>
              </label>
            </div>
            <UFld label="Name" value={form.name} on={(v) => setForm({ ...form, name: v })} />
            <div>
              <label className="text-xs text-muted-foreground">Bio</label>
              <textarea value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })}
                placeholder="Tell the assistant about yourself..."
                className="mt-1 w-full rounded-lg bg-input/50 border border-border px-3 py-2 text-sm min-h-[80px]" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <UFld label="Age" value={form.age} on={(v) => setForm({ ...form, age: v })} />
              <UFld label="Location" value={form.location} on={(v) => setForm({ ...form, location: v })} />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Interests</label>
              <div className="flex gap-1.5 mt-1 flex-wrap">
                {form.interests.map((it: string, i: number) => (
                  <span key={i} className="px-2 py-1 text-xs rounded-full bg-primary/20 flex items-center gap-1">
                    {it}
                    <button onClick={() => setForm({ ...form, interests: form.interests.filter((_: any, j: number) => j !== i) })}>
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2 mt-2">
                <input value={interestInput} onChange={(e) => setInterestInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && interestInput.trim()) {
                      e.preventDefault();
                      setForm({ ...form, interests: [...form.interests, interestInput.trim()] });
                      setInterestInput("");
                    }
                  }}
                  placeholder="Add interest..."
                  className="flex-1 rounded-lg bg-input/50 border border-border px-3 py-2 text-xs" />
              </div>
            </div>
            <button onClick={save} disabled={saving}
              className="w-full rounded-xl grad-primary text-white font-semibold py-3 text-sm active:scale-[0.98] transition">
              {saving ? "Saving..." : "Save"}
            </button>
            <p className="text-[10px] text-center text-muted-foreground">This helps the assistant know you better</p>
          </>
        )}
      </div>
    </div>
  );
}

function UFld({ label, value, on }: { label: string; value: string; on: (v: string) => void }) {
  return (
    <div>
      <label className="text-xs text-muted-foreground">{label}</label>
      <input value={value} onChange={(e) => on(e.target.value)}
        className="mt-1 w-full rounded-lg bg-input/50 border border-border px-3 py-2 text-sm" />
    </div>
  );
}

// ============== Run preview modal (HTML code blocks) ==============
function RunPreviewModal({ code, onClose }: { code: string; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-sm flex flex-col p-4" onClick={onClose}>
      <div className="mx-auto w-full max-w-4xl flex-1 flex flex-col bg-background rounded-2xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-border">
          <div className="text-sm font-semibold">Live Preview</div>
          <button onClick={onClose} className="h-8 w-8 rounded-full hover:bg-muted flex items-center justify-center"
            aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <iframe srcDoc={code} sandbox="allow-scripts" title="Preview"
          className="flex-1 w-full bg-white" />
      </div>
    </div>
  );
}

// ============== Voice Call overlay (ElevenLabs TTS) ==============
type CallStatus = "ringing" | "connected" | "listening" | "speaking" | "thinking";

function CallOverlay({
  guestId, messages, onClose, onMessage, sendFn,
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
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const convoRef = useRef<Msg[]>(messages);
  const endedRef = useRef(false);
  const mutedRef = useRef(false);
  const elevenKeyRef = useRef<boolean>(false);
  const getKeyFn = useServerFn(getCallVoiceKey);
  const speakFn = useServerFn(speakViaElevenLabs);

  convoRef.current = messages;
  mutedRef.current = muted;

  // check (server-side) whether ElevenLabs is configured — never expose the key
  useEffect(() => {
    getKeyFn({}).then((r) => { elevenKeyRef.current = !!r.hasKey; }).catch(() => {});
  }, [getKeyFn]);

  const speakWithEleven = useCallback(async (text: string) => {
    const r = await speakFn({ data: { text } });
    if ("error" in r) throw new Error(r.error);
    const audio = new Audio(`data:audio/mp3;base64,${r.audioBase64}`);
    audioRef.current = audio;
    await new Promise<void>((resolve) => {
      audio.onended = () => resolve();
      audio.onerror = () => resolve();
      audio.play().catch(() => resolve());
    });
  }, [speakFn]);

  const speakFallback = useCallback((text: string) =>
    new Promise<void>((resolve) => {
      if (!("speechSynthesis" in window)) return resolve();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 1.0;
      u.onend = () => resolve();
      u.onerror = () => resolve();
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    }), []);

  const speak = useCallback(async (text: string) => {
    if (elevenKeyRef.current) {
      try { await speakWithEleven(text); return; } catch {}
    }
    await speakFallback(text);
  }, [speakWithEleven, speakFallback]);

  const listenOnce = useCallback(() =>
    new Promise<string>((resolve, reject) => {
      const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (!SR) { reject(new Error("no_speech_recognition")); return; }
      const r = new SR();
      r.continuous = false; r.interimResults = false; r.lang = "en-US";
      let final = "";
      r.onresult = (e: any) => {
        final = Array.from(e.results as any[]).map((res: any) => res[0].transcript).join("");
      };
      r.onend = () => resolve(final.trim());
      r.onerror = (e: any) => {
        if (e.error === "no-speech") resolve("");
        else reject(new Error(e.error));
      };
      recogRef.current = r;
      try { r.start(); } catch (err) { reject(err as Error); }
    }), []);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      await new Promise((r) => setTimeout(r, 2000));
      if (cancelled || endedRef.current) return;
      setStatus("connected");
      await speak("Hi, this is Arslan's assistant. How can I help?");
      if (cancelled || endedRef.current) return;
      while (!cancelled && !endedRef.current) {
        setStatus("listening");
        if (mutedRef.current) { await new Promise((r) => setTimeout(r, 500)); continue; }
        let userText = "";
        try {
          userText = await listenOnce();
        } catch (e) {
          if ((e as Error).message === "no_speech_recognition") {
            setStatus("connected");
            await speak("Voice recognition isn't supported on this browser. Please try Chrome on Android.");
            endCall();
            return;
          }
          continue;
        }
        if (cancelled || endedRef.current) return;
        if (!userText) continue;
        onMessage("user", userText);
        setStatus("thinking");
        try {
          const payload = [
            ...convoRef.current.filter((m) => m.role !== "system").slice(-18).map((m) => ({
              role: m.role as "user" | "assistant" | "admin", content: m.content,
            })),
            { role: "user" as const, content: userText },
          ];
          const r = await sendFn({ data: { guestId, messages: payload } });
          if (cancelled || endedRef.current) return;
          if ("error" in r) { await speak("Sorry, I'm temporarily unavailable."); continue; }
          if (!r.reply) continue;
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
      cancelled = true; endedRef.current = true;
      try { recogRef.current?.stop(); } catch {}
      try { audioRef.current?.pause(); } catch {}
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function endCall() {
    endedRef.current = true;
    try { recogRef.current?.stop(); } catch {}
    try { audioRef.current?.pause(); } catch {}
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    onClose();
  }

  const statusText = status === "ringing" ? "Ringing…" :
    status === "connected" ? "Connected" :
    status === "listening" ? "Listening…" :
    status === "thinking" ? "Thinking…" : "Assistant speaking…";

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-between p-8 text-white"
      style={{
        background: "radial-gradient(circle at 30% 20%, rgba(108,61,232,0.35), transparent 60%), radial-gradient(circle at 70% 80%, rgba(255,184,48,0.25), transparent 60%), #07070b",
        animation: "fadeIn 0.3s ease",
      }}>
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
        </div>
        <div className="text-base font-medium text-white/90">{statusText}</div>
      </div>
      <div className="relative z-10 flex items-center gap-6 pb-8">
        <button onClick={() => setMuted((m) => !m)}
          className={`h-14 w-14 rounded-full flex items-center justify-center transition active:scale-95 ${
            muted ? "bg-white/20" : "bg-white/10 hover:bg-white/20"
          }`} aria-label={muted ? "Unmute" : "Mute"}>
          <Mic className="h-5 w-5" />
        </button>
        <button onClick={endCall}
          className="h-16 w-16 rounded-full flex items-center justify-center bg-destructive hover:bg-destructive/90 active:scale-95 transition shadow-lg"
          aria-label="End call">
          <PhoneOff className="h-6 w-6" />
        </button>
      </div>
    </div>
  );
}
