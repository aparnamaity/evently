/**
 * downloadTicket.js
 * -----------------
 * Exports a clean downloadable SVG pass containing the rendered QR code SVG
 * and ticket details, with zero external canvas dependencies.
 */
export function downloadTicketPass(qrWrapperEl, ticket, eventTitle) {
  if (!qrWrapperEl || !ticket) return;
  const svgEl = qrWrapperEl.querySelector('svg');
  if (!svgEl) return;

  const qrMarkup = new XMLSerializer().serializeToString(svgEl);
  const safeTitle = (eventTitle || 'Evently Event').replace(/[<>&]/g, '');
  const safeCode = (ticket.ticket_code || '').replace(/[<>&]/g, '');

  const passSvg = `
<svg xmlns="http://www.w3.org/2000/svg" width="520" height="240" viewBox="0 0 520 240">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#140c2b"/>
      <stop offset="100%" stop-color="#2a114b"/>
    </linearGradient>
  </defs>
  <rect width="520" height="240" rx="20" fill="url(#bg)" stroke="#8b5cf6" stroke-width="2"/>
  <text x="28" y="42" fill="#ec4899" font-family="sans-serif" font-size="13" font-weight="bold">EVENTLY DIGITAL PASS</text>
  <text x="28" y="76" fill="#ffffff" font-family="sans-serif" font-size="20" font-weight="bold">${safeTitle.slice(0, 32)}</text>
  <text x="28" y="108" fill="#cbd5e1" font-family="sans-serif" font-size="14">Tier: ${ticket.ticket_type_name || 'Standard'} · Seat: ${ticket.seat_label || 'GA'}</text>
  <text x="28" y="136" fill="#cbd5e1" font-family="sans-serif" font-size="14">Booking #${ticket.booking_id}</text>
  <rect x="28" y="162" fill="#ffffff14" width="235" height="44" rx="10"/>
  <text x="42" y="190" fill="#f472b6" font-family="monospace" font-size="16" font-weight="bold">${safeCode}</text>
  <rect x="330" y="34" width="160" height="160" rx="14" fill="#ffffff"/>
  <g transform="translate(346, 50)">
    ${qrMarkup}
  </g>
</svg>`.trim();

  const blob = new Blob([passSvg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeCode || 'evently-ticket'}.svg`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
