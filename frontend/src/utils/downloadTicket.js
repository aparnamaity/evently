/**
 * downloadTicket.js
 * -----------------
 * Exports a clean downloadable SVG digital event pass containing Evently branding,
 * event metadata, attendee, seat/tier, booking ID, and the rendered QR code SVG,
 * plus a clean print helper for individual tickets.
 */

function escXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function downloadTicketPass(qrWrapperEl, ticket, bookingOrTitle) {
  if (!qrWrapperEl || !ticket) return;
  const svgEl = qrWrapperEl.querySelector('svg');
  if (!svgEl) return;

  const isObj = bookingOrTitle && typeof bookingOrTitle === 'object';
  const eventTitle = isObj ? bookingOrTitle.event_title || bookingOrTitle.event?.title : bookingOrTitle;
  const artist = isObj ? bookingOrTitle.artist || bookingOrTitle.event?.artist : '';
  const venue = isObj ? bookingOrTitle.venue || bookingOrTitle.event?.venue : '';
  const city = isObj ? bookingOrTitle.city || bookingOrTitle.event?.city : '';
  const attendee = isObj ? bookingOrTitle.attendee_name : '';
  const dateStr = isObj && bookingOrTitle.event_date
    ? new Date(bookingOrTitle.event_date).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      })
    : '';

  const qrMarkup = new XMLSerializer().serializeToString(svgEl);
  const safeTitle = escXml((eventTitle || 'Evently Live Experience').slice(0, 36));
  const safeArtist = escXml((artist || '').slice(0, 42));
  const safeWhere = escXml([venue, city].filter(Boolean).join(', ').slice(0, 46));
  const safeDate = escXml(dateStr);
  const safeAttendee = escXml((attendee || 'Guest').slice(0, 28));
  const safeTier = escXml(ticket.ticket_type_name || 'Standard');
  const safeSeat = escXml(ticket.seat_label || 'GA');
  const safeCode = escXml(ticket.ticket_code || '');

  const passSvg = `
<svg xmlns="http://www.w3.org/2000/svg" width="660" height="280" viewBox="0 0 660 280">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#101B3D"/>
      <stop offset="55%" stop-color="#172554"/>
      <stop offset="100%" stop-color="#2a114b"/>
    </linearGradient>
    <linearGradient id="accent" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#8b5cf6"/>
      <stop offset="100%" stop-color="#ec4899"/>
    </linearGradient>
  </defs>
  <rect width="660" height="280" rx="22" fill="url(#bg)" stroke="#8b5cf6" stroke-opacity="0.55" stroke-width="2"/>
  <rect x="0" y="0" width="660" height="8" rx="4" fill="url(#accent)"/>

  <!-- Perforation divider & notches -->
  <line x1="448" y1="22" x2="448" y2="258" stroke="#ffffff" stroke-opacity="0.22" stroke-width="2" stroke-dasharray="6 6"/>
  <circle cx="448" cy="0" r="12" fill="#090514"/>
  <circle cx="448" cy="280" r="12" fill="#090514"/>

  <!-- Left Details -->
  <text x="28" y="42" fill="#ec4899" font-family="sans-serif" font-size="12" font-weight="bold" letter-spacing="2">EVENTLY DIGITAL PASS</text>
  <text x="28" y="76" fill="#ffffff" font-family="sans-serif" font-size="21" font-weight="bold">${safeTitle}</text>
  <text x="28" y="100" fill="#e879f9" font-family="sans-serif" font-size="13" font-weight="600">${safeArtist}</text>
  <text x="28" y="130" fill="#cbd5e1" font-family="sans-serif" font-size="12">${safeDate}</text>
  <text x="28" y="150" fill="#94a3b8" font-family="sans-serif" font-size="12">${safeWhere}</text>

  <rect x="28" y="172" width="126" height="44" rx="10" fill="#ffffff10"/>
  <text x="38" y="189" fill="#94a3b8" font-family="sans-serif" font-size="10">ATTENDEE</text>
  <text x="38" y="207" fill="#ffffff" font-family="sans-serif" font-size="12" font-weight="bold">${safeAttendee}</text>

  <rect x="164" y="172" width="124" height="44" rx="10" fill="#ffffff10"/>
  <text x="174" y="189" fill="#94a3b8" font-family="sans-serif" font-size="10">CATEGORY</text>
  <text x="174" y="207" fill="#ffffff" font-family="sans-serif" font-size="12" font-weight="bold">${safeTier}</text>

  <rect x="298" y="172" width="124" height="44" rx="10" fill="#ec489928"/>
  <text x="308" y="189" fill="#f9a8d4" font-family="sans-serif" font-size="10">SEAT</text>
  <text x="308" y="207" fill="#ffffff" font-family="sans-serif" font-size="13" font-weight="bold">${safeSeat}</text>

  <text x="28" y="248" fill="#94a3b8" font-family="sans-serif" font-size="12">Booking #${ticket.booking_id}</text>
  <text x="148" y="248" fill="#f472b6" font-family="monospace" font-size="13" font-weight="bold">${safeCode}</text>

  <!-- Right QR Stub -->
  <rect x="478" y="34" width="154" height="154" rx="16" fill="#ffffff"/>
  <g transform="translate(493, 49)">
    ${qrMarkup}
  </g>
  <text x="555" y="214" text-anchor="middle" fill="#cbd5e1" font-family="sans-serif" font-size="11" font-weight="bold">SCAN AT GATE</text>
  <text x="555" y="234" text-anchor="middle" fill="#f472b6" font-family="monospace" font-size="11">${safeCode}</text>
</svg>`.trim();

  const blob = new Blob([passSvg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${(ticket.ticket_code || 'evently-ticket').replace(/[^a-zA-Z0-9_-]/g, '')}.svg`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function printTicketPass(qrWrapperEl, ticket, booking) {
  if (!qrWrapperEl || !ticket) return;
  const svgEl = qrWrapperEl.querySelector('svg');
  if (!svgEl) return;

  const qrMarkup = new XMLSerializer().serializeToString(svgEl);
  const eventTitle = escXml(booking?.event_title || booking?.event?.title || 'Evently Event');
  const artist = escXml(booking?.artist || booking?.event?.artist || '');
  const venue = escXml(booking?.venue || booking?.event?.venue || '');
  const city = escXml(booking?.city || booking?.event?.city || '');
  const attendee = escXml(booking?.attendee_name || 'Guest');
  const dateStr = booking?.event_date
    ? escXml(
        new Date(booking.event_date).toLocaleString('en-IN', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        })
      )
    : '';
  const tier = escXml(ticket.ticket_type_name || 'Standard');
  const seat = escXml(ticket.seat_label || 'GA');
  const code = escXml(ticket.ticket_code || '');

  const win = window.open('', '_blank', 'width=760,height=480');
  if (!win) return;

  win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Evently Pass — ${code}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #0B132B; color: #f8fafc; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; }
    .ticket { width: 680px; border-radius: 22px; overflow: hidden; background: linear-gradient(135deg, #101B3D 0%, #172554 50%, #2a114b 100%); border: 2px solid #8b5cf6; display: flex; box-shadow: 0 20px 50px rgba(0,0,0,0.5); }
    .main { flex: 1; padding: 24px 28px; border-right: 2px dashed rgba(255,255,255,0.22); }
    .stub { width: 210px; padding: 24px 20px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; background: rgba(9,5,20,0.35); }
    .brand { color: #ec4899; font-weight: 800; font-size: 12px; letter-spacing: 0.18em; text-transform: uppercase; margin-bottom: 10px; }
    h1 { font-size: 22px; margin: 0 0 4px; color: #fff; }
    .artist { color: #e879f9; font-weight: 600; font-size: 14px; margin-bottom: 14px; }
    .meta { font-size: 13px; color: #cbd5e1; line-height: 1.6; margin-bottom: 18px; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .box { background: rgba(255,255,255,0.07); border: 1px solid rgba(255,255,255,0.12); border-radius: 10px; padding: 8px 10px; }
    .lbl { font-size: 10px; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.08em; }
    .val { font-size: 13px; font-weight: 700; color: #fff; margin-top: 2px; }
    .qr { background: #fff; padding: 10px; border-radius: 14px; display: inline-block; }
    .code { font-family: monospace; color: #f472b6; font-size: 12px; font-weight: 700; margin-top: 10px; }
    @media print { body { background: #fff; } }
  </style>
</head>
<body>
  <div class="ticket">
    <div class="main">
      <div class="brand">Evently Digital Pass</div>
      <h1>${eventTitle}</h1>
      ${artist ? `<div class="artist">${artist}</div>` : ''}
      <div class="meta">${dateStr}<br/>${venue}${city ? `, ${city}` : ''}</div>
      <div class="grid">
        <div class="box"><div class="lbl">Attendee</div><div class="val">${attendee}</div></div>
        <div class="box"><div class="lbl">Category</div><div class="val">${tier}</div></div>
        <div class="box"><div class="lbl">Seat</div><div class="val">${seat}</div></div>
      </div>
      <div style="margin-top:14px;font-size:12px;color:#94a3b8;">Booking #${ticket.booking_id} · Status: Confirmed</div>
    </div>
    <div class="stub">
      <div class="qr">${qrMarkup}</div>
      <div class="code">${code}</div>
    </div>
  </div>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`);
  win.document.close();
}
