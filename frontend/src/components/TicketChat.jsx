import { useCallback, useEffect, useRef, useState } from 'react';
import { ImagePlus, Send, X } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { useLiveRefresh } from '../hooks/useLiveRefresh';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { compressImage } from '../utils/imageCompressor';
import ImageModal from './ImageModal';

/** The conversation inside one support ticket, for students and for staff (`asStaff`). */
export default function TicketChat({ ticket, asStaff = false, header, onSent }) {
  const toast = useToast();
  const [messages, setMessages] = useState(null);
  const [text, setText] = useState('');
  const [image, setImage] = useState(null);
  const [zoom, setZoom] = useState(null);
  const [sending, setSending] = useState(false);
  const list = useRef(null);
  const input = useRef(null);

  const load = useCallback(() => api.support.getMessages(ticket.id).then((d) => setMessages(d.messages)).catch(() => setMessages((m) => m ?? [])), [ticket.id]);
  useEffect(() => {
    load();
  }, [load]);
  useLiveRefresh(load, { intervalMs: 8000 });
  const count = messages?.length;
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [count]);

  const choose = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      setImage(await compressImage(file));
    } catch (err) {
      toast(err.message || 'Could not use that picture', 'error');
    }
  };
  const send = async (event) => {
    event.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    try {
      await api.support.sendMessage(ticket.id, text.trim(), image);
      setText('');
      setImage(null);
      await load();
      onSent?.();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSending(false);
    }
  };

  const first = { id: 'first', is_admin: false, content: ticket.description, attachment_url: ticket.proof_url, created_at: ticket.created_at };
  return (
    <section aria-label={ticket.subject} className="card flex h-[36rem] flex-col overflow-hidden !p-0">
      <div className="border-b border-cw-border bg-cw-bg-alt p-4">{header}</div>
      <div ref={list} className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
        {[first, ...(messages ?? [])].map((m) => {
          const mine = Boolean(m.is_admin) === asStaff;
          return (
            <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
              <span className="mb-1 text-xs text-cw-text-3">{m.is_admin ? 'SkillBridge team' : asStaff ? ticket.user?.full_name || 'Student' : 'You'} · {formatDateTime(m.created_at)}</span>
              <div className={`max-w-[85%] whitespace-pre-wrap break-words rounded-xl px-3.5 py-2.5 text-sm ${mine ? 'bg-freelance text-white' : 'border border-cw-border bg-cw-bg-alt'}`}>
                {m.content}
                {m.attachment_url && (
                  <button type="button" onClick={() => setZoom(m.attachment_url)} className="mt-2 block">
                    <img src={m.attachment_url} alt="Attachment, press to enlarge" className="max-h-40 rounded-lg" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {image && (
        <div className="flex items-center gap-2 border-t border-cw-border px-3 pt-3">
          <img src={image} alt="Ready to send" className="h-14 rounded-lg border border-cw-border" />
          <button type="button" onClick={() => setImage(null)} aria-label="Remove picture" className="icon-btn"><X className="h-4 w-4" /></button>
        </div>
      )}
      <form onSubmit={send} className="flex items-center gap-2 border-t border-cw-border p-3">
        <button type="button" onClick={() => input.current.click()} aria-label="Attach a picture" className="icon-btn"><ImagePlus className="h-5 w-5" /></button>
        <input ref={input} type="file" accept="image/*" onChange={choose} className="hidden" />
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} aria-label="Your reply" placeholder="Write a reply" className="field flex-1" />
        <button type="submit" disabled={!text.trim() || sending} className="btn-primary" aria-label="Send"><Send className="h-4 w-4" /></button>
      </form>
      {zoom && <ImageModal src={zoom} alt="Attachment" onClose={() => setZoom(null)} />}
    </section>
  );
}
