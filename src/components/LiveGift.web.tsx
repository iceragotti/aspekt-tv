import React, { useEffect, useRef, useState } from 'react';

const glass = {
  display: 'inline-block', width: 23, height: 32, borderRadius: 5,
  border: '1px solid #fff9', transform: 'skewY(-18deg)',
} as const;

export default function LiveGift() {
  const [gift, setGift] = useState<{ sender: string; sequence: number } | null>(null);
  const channel = useRef<BroadcastChannel | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const notice = useRef<HTMLDivElement>(null);
  const sequence = useRef(0);

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const connection = new BroadcastChannel('aspekt-live-gift-preview');
    channel.current = connection;
    connection.onmessage = ({ data }) => {
      if (typeof data?.sender === 'string') {
        setGift({ sender: data.sender.slice(0, 60), sequence: ++sequence.current });
      }
    };
    return () => {
      connection.close();
      channel.current = null;
    };
  }, []);

  useEffect(() => {
    if (!gift) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reducedMotion) {
      notice.current?.querySelectorAll('i').forEach((pane, index) => {
        pane.animate([
          { transform: 'translateX(' + (index ? 14 : -14) + 'px) rotateY(80deg)', opacity: 0 },
          { transform: 'translateX(0) skewY(-18deg)', opacity: 1 },
        ], { duration: 750, easing: 'ease-out' });
      });
    }
    const timer = window.setTimeout(() => setGift(null), 4200);
    return () => window.clearTimeout(timer);
  }, [gift]);

  function send() {
    const sender = 'Testzuschauer';
    dialog.current?.close();
    channel.current?.postMessage({ sender });
    setGift({ sender, sequence: ++sequence.current });
  }

  return (
    <section aria-label="Live-Geschenke" style={{ color: '#f5f4fa', fontFamily: 'system-ui' }}>
      <div role="status" style={{ minHeight: 56 }}>
        {gift && <div key={gift.sequence} ref={notice} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 10, borderRadius: 12, background: '#252137' }}>
          <span aria-hidden="true" style={{ display: 'inline-flex', flexShrink: 0 }}>
            <i style={{ ...glass, background: 'linear-gradient(145deg,#bffef3,#148982)' }} />
            <i style={{ ...glass, marginLeft: -7, background: 'linear-gradient(145deg,#eed9ff,#8051c8cc)' }} />
          </span>
          <span><strong>{gift.sender}</strong> schenkt einen Perspektivwechsel <small>· Test</small></span>
        </div>}
      </div>
      <button style={button} onClick={() => dialog.current?.showModal()}>Geschenk senden</button>
      <dialog ref={dialog} aria-labelledby="gift-title" style={{ position: 'fixed', inset: 'auto 0 0', margin: '0 auto', boxSizing: 'border-box', width: 'min(100%, 520px)', padding: 24, border: '1px solid #57516d', borderRadius: '24px 24px 0 0', background: '#211d30', color: '#f5f4fa' }}>
        <h2 id="gift-title" style={{ marginTop: 0 }}>Perspektivwechsel</h2>
        <p>Für die ASPEKT-Live-Sendung</p>
        <p>Beispielpreis 5,00 € · Test ohne Abbuchung</p>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button style={button} onClick={send}>Testgeschenk senden</button>
          <button style={{ ...button, background: '#3e3750', color: '#fff' }} onClick={() => dialog.current?.close()}>Schließen</button>
        </div>
      </dialog>
    </section>
  );
}

const button = {
  minHeight: 44, padding: '0 16px', border: 0, borderRadius: 11,
  background: '#bdf7e6', color: '#142723', fontWeight: 700, cursor: 'pointer',
} as const;
