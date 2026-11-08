"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui";

export type ChatMessage = {
  id: number;
  body: string;
  created_at: string;
  is_system: boolean;
  sender_company: string | null;
};

export function Chat({
  appointmentId,
  myCompanyId,
  myUserId,
  initial,
  names,
  readOnly,
}: {
  appointmentId: string;
  myCompanyId: string;
  myUserId: string;
  initial: ChatMessage[];
  names: Record<string, string>;
  readOnly?: boolean;
}) {
  const [messages, setMessages] = useState(initial);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const supabase = createClient();
    const ch = supabase
      .channel(`chat-${appointmentId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `appointment_id=eq.${appointmentId}` },
        (payload) => {
          const m = payload.new as ChatMessage;
          setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [appointmentId]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "nearest" });
  }, [messages.length]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setSending(true);
    setError(null);
    const { data, error } = await createClient()
      .from("messages")
      .insert({ appointment_id: appointmentId, sender_user: myUserId, sender_company: myCompanyId, body })
      .select("id, body, created_at, is_system, sender_company")
      .single();
    setSending(false);
    if (error) return setError("Message non envoyé. Vérifie ta connexion et réessaie.");
    setText("");
    setMessages((prev) => (prev.some((x) => x.id === data.id) ? prev : [...prev, data]));
  }

  return (
    <section className="flex flex-col gap-3" aria-label="Discussion">
      <h2 className="text-xl font-bold">Discussion</h2>
      <ol className="flex max-h-[50vh] flex-col gap-2 overflow-y-auto rounded-2xl border border-line bg-surface p-3" aria-live="polite">
        {messages.length === 0 ? <li className="text-center text-muted">Aucun message.</li> : null}
        {messages.map((m) => {
          const mine = m.sender_company === myCompanyId && !m.is_system;
          const time = new Date(m.created_at).toLocaleString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
          if (m.is_system) {
            return (
              <li key={m.id} className="self-center rounded-lg bg-surface-2 px-3 py-1.5 text-center text-sm text-muted">
                {m.body} <span className="whitespace-nowrap text-xs">· {time}</span>
              </li>
            );
          }
          return (
            <li key={m.id} className={`max-w-[85%] rounded-2xl px-3 py-2 ${mine ? "self-end bg-brand/20" : "self-start bg-surface-2"}`}>
              {!mine ? <p className="text-xs font-semibold text-gold">{names[m.sender_company ?? ""] ?? "Partenaire"}</p> : null}
              <p className="whitespace-pre-wrap break-words">{m.body}</p>
              <p className="text-right text-xs text-muted">{time}</p>
            </li>
          );
        })}
        <div ref={bottom} />
      </ol>
      {readOnly ? null : (
        <form onSubmit={send} className="flex gap-2">
          <label htmlFor="msg" className="sr-only">Ton message</label>
          <input
            id="msg"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={2000}
            placeholder="Ton message…"
            className="min-h-12 min-w-0 flex-1 rounded-xl border border-line bg-surface-2 px-4"
            autoComplete="off"
          />
          <Button type="submit" disabled={sending || !text.trim()}>Envoyer</Button>
        </form>
      )}
      {error ? <p className="text-sm text-danger" role="alert">{error}</p> : null}
    </section>
  );
}
