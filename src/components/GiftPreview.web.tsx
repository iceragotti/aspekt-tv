import React from 'react';
import LiveGift from './LiveGift.web';

export default function GiftPreview() {
  return (
    <main style={{ boxSizing: 'border-box', minHeight: '100vh', padding: '32px 18px', background: '#15131d', color: '#f5f4fa', fontFamily: 'system-ui' }}>
      <div style={{ maxWidth: 680, margin: 'auto' }}>
        <h1>ASPEKT LIVE</h1>
        <div style={{ display: 'grid', placeItems: 'center', aspectRatio: '16 / 9', borderRadius: 16, background: 'radial-gradient(ellipse at 70% 20%, #373150, #201b2d 52%, #100e18)', border: '1px solid #423950' }}>
          <span>Testsendung · Geschenk-Vorschau</span>
        </div>
        <LiveGift />
        <p>Öffne diese Vorschau in einem zweiten Tab desselben Browsers. Sende das Geschenk in einem Tab und beobachte den anderen.</p>
      </div>
    </main>
  );
}
