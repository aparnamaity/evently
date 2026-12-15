import { useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Calendar,
  Download,
  Eye,
  MapPin,
  Printer,
  Ticket,
  User,
  X,
} from 'lucide-react';
import { formatEventDate, formatEventTime } from '../utils/formatters';
import { downloadTicketPass, printTicketPass } from '../utils/downloadTicket';
import { useSound } from '../hooks/useSound';
import EventPoster from './EventPoster';
import { EventlyMark } from './EventlyLogo';

function getStatusPill(bookingStatus, isUsed) {
  if (bookingStatus === 'cancelled') {
    return {
      label: 'Cancelled',
      classes: 'bg-rose-500/20 text-rose-300 border-rose-500/35',
    };
  }
  if (isUsed) {
    return {
      label: 'Checked In',
      classes: 'bg-slate-500/25 text-slate-300 border-slate-400/35',
    };
  }
  return {
    label: 'Confirmed',
    classes: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35',
  };
}

/**
 * DigitalTicketPass
 * -----------------
 * Premium perforated digital event ticket card featuring deep navy + purple/pink
 * branding, event artwork, seat & category stub, live QR code, modal preview,
 * SVG pass download, and print view.
 */
export default function DigitalTicketPass({ ticket, booking }) {
  const { playClick } = useSound();
  const qrRef = useRef(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const eventTitle = booking?.event_title || booking?.event?.title || 'Evently Live Event';
  const artist = booking?.artist || booking?.event?.artist || '';
  const venue = booking?.venue || booking?.event?.venue || '';
  const city = booking?.city || booking?.event?.city || '';
  const eventDate = booking?.event_date || booking?.event?.event_date;
  const posterUrl = booking?.poster_url || booking?.event?.poster_url;
  const attendeeName = booking?.attendee_name || 'Guest Attendee';
  const statusPill = getStatusPill(booking?.status, ticket?.is_used);
  const isCancelled = booking?.status === 'cancelled';

  const qrPayload = JSON.stringify({
    booking_id: booking?.id,
    ticket_code: ticket?.ticket_code,
    event: eventTitle,
    seat: ticket?.seat_label || 'GA',
  });

  return (
    <>
      <article className="relative rounded-3xl overflow-hidden border border-brand-violet/35 bg-gradient-to-br from-[#101B3D] via-[#172554]/85 to-[#220e3f] shadow-glow-navy flex flex-col sm:flex-row">
        {/* Top gradient strip */}
        <div
          aria-hidden="true"
          className="absolute top-0 left-0 right-0 h-1 bg-brand-gradient"
        />

        {/* Left / Main Pass Body */}
        <div className="flex-1 p-5 flex flex-col justify-between gap-4 min-w-0">
          {/* Header row: Evently Mark + Status */}
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2">
              <EventlyMark className="w-6 h-6 rounded-lg" />
              <span className="text-[11px] font-display font-bold uppercase tracking-[0.18em] text-brand-fuchsia">
                Evently Pass
              </span>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusPill.classes}`}
            >
              {statusPill.label}
            </span>
          </div>

          {/* Poster + Event Info */}
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-14 aspect-[3/4] rounded-xl overflow-hidden border border-white/15 shrink-0 bg-navy-950">
              <EventPoster
                event={{
                  id: booking?.event_id,
                  title: eventTitle,
                  artist,
                  poster_url: posterUrl,
                }}
                size="sm"
              />
            </div>

            <div className="min-w-0 space-y-1">
              <h3 className="font-display font-extrabold text-base sm:text-lg text-white leading-snug line-clamp-2">
                {eventTitle}
              </h3>
              {artist && (
                <p className="text-xs font-semibold text-brand-fuchsia truncate">{artist}</p>
              )}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-300 pt-0.5">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-brand-violet shrink-0" />
                  {formatEventDate(eventDate)}
                  {eventDate ? ` · ${formatEventTime(eventDate)}` : ''}
                </span>
                <span className="inline-flex items-center gap-1 truncate">
                  <MapPin className="w-3 h-3 text-brand-magenta shrink-0" />
                  {venue}
                  {city ? `, ${city}` : ''}
                </span>
              </div>
            </div>
          </div>

          {/* Metadata Strip: Attendee / Category / Seat / Booking ID */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <div className="px-3 py-2 rounded-xl bg-white/[0.06] border border-white/10 min-w-0 overflow-hidden">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                Attendee
              </span>
              <span
                title={attendeeName}
                className="text-xs font-semibold text-white truncate block mt-0.5"
              >
                {attendeeName}
              </span>
            </div>
            <div className="px-3 py-2 rounded-xl bg-white/[0.06] border border-white/10 min-w-0 overflow-hidden">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                Category
              </span>
              <span
                title={ticket.ticket_type_name || ticket.ticket_type?.name || 'Standard'}
                className="text-xs font-semibold text-white truncate block mt-0.5"
              >
                {ticket.ticket_type_name || ticket.ticket_type?.name || 'Standard'}
              </span>
            </div>
            <div className="px-3 py-2 rounded-xl bg-brand-magenta/15 border border-brand-magenta/30 min-w-0 overflow-hidden">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-pink-200 block">
                Seat
              </span>
              <span
                title={ticket.seat_label || 'GA'}
                className="text-xs font-extrabold text-white truncate block mt-0.5"
              >
                {ticket.seat_label || 'GA'}
              </span>
            </div>
            <div className="px-3 py-2 rounded-xl bg-white/[0.06] border border-white/10 min-w-0 overflow-hidden">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                Booking
              </span>
              <span
                title={`#${booking?.id}`}
                className="text-xs font-mono font-semibold text-white truncate block mt-0.5"
              >
                #{booking?.id}
              </span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                playClick();
                setPreviewOpen(true);
              }}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors"
            >
              <Eye className="w-3.5 h-3.5 text-brand-violet" />
              View
            </button>
            <button
              type="button"
              onClick={() => {
                playClick();
                downloadTicketPass(qrRef.current, ticket, booking);
              }}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-brand-magenta" />
              Download
            </button>
            <button
              type="button"
              onClick={() => {
                playClick();
                printTicketPass(qrRef.current, ticket, booking);
              }}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors"
            >
              <Printer className="w-3.5 h-3.5 text-slate-200" />
              Print
            </button>
          </div>
        </div>

        {/* Perforated Stub Divider + QR Code */}
        <div className="relative sm:w-44 border-t sm:border-t-0 sm:border-l border-dashed border-white/20 bg-surface-950/45 p-5 flex flex-row sm:flex-col items-center justify-between sm:justify-center gap-3 shrink-0">
          {/* Ticket Semi-circle Notches */}
          <span
            aria-hidden="true"
            className="hidden sm:block absolute -top-3 -left-3 w-6 h-6 rounded-full bg-surface-950 border border-white/10"
          />
          <span
            aria-hidden="true"
            className="hidden sm:block absolute -bottom-3 -left-3 w-6 h-6 rounded-full bg-surface-950 border border-white/10"
          />

          <div
            ref={qrRef}
            className={`p-2.5 rounded-2xl bg-white shadow-lg ${
              isCancelled ? 'opacity-40 grayscale' : ''
            }`}
          >
            <QRCodeSVG value={qrPayload} size={96} level="M" />
          </div>

          <div className="text-right sm:text-center space-y-0.5">
            <div className="text-[10px] uppercase tracking-widest text-slate-400">
              Gate Code
            </div>
            <div className="font-mono text-xs font-bold text-brand-fuchsia break-all">
              {ticket.ticket_code}
            </div>
          </div>
        </div>
      </article>

      {/* Full Individual Ticket Modal Preview */}
      {previewOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Ticket pass ${ticket.ticket_code}`}
        >
          <div className="w-full max-w-md rounded-3xl overflow-hidden border border-brand-violet/45 bg-gradient-to-b from-[#101B3D] via-[#172554]/90 to-[#140c2b] shadow-2xl animate-fade-up">
            <div className="h-1.5 bg-brand-gradient" />
            <div className="p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div className="inline-flex items-center gap-2">
                  <EventlyMark className="w-7 h-7 rounded-lg" />
                  <span className="font-display font-bold text-xs uppercase tracking-[0.2em] text-brand-fuchsia">
                    Evently Digital Pass
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  aria-label="Close ticket preview"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex items-center gap-4">
                <div className="w-16 aspect-[3/4] rounded-xl overflow-hidden border border-white/15 shrink-0">
                  <EventPoster
                    event={{ id: booking?.event_id, title: eventTitle, poster_url: posterUrl }}
                    size="sm"
                  />
                </div>
                <div className="min-w-0">
                  <h4 className="font-display font-extrabold text-xl text-white leading-tight">
                    {eventTitle}
                  </h4>
                  {artist && (
                    <p className="text-sm font-semibold text-brand-fuchsia mt-0.5">{artist}</p>
                  )}
                  <p className="text-xs text-slate-300 mt-1">
                    {formatEventDate(eventDate)}
                    {eventDate ? ` · ${formatEventTime(eventDate)}` : ''}
                  </p>
                  <p className="text-xs text-slate-400">
                    {venue}
                    {city ? `, ${city}` : ''}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-white/[0.06] border border-white/10">
                  <span className="text-slate-400 flex items-center gap-1">
                    <User className="w-3 h-3" /> Attendee
                  </span>
                  <strong className="text-white block mt-0.5 truncate">{attendeeName}</strong>
                </div>
                <div className="p-3 rounded-xl bg-white/[0.06] border border-white/10">
                  <span className="text-slate-400 flex items-center gap-1">
                    <Ticket className="w-3 h-3" /> Tier &amp; Seat
                  </span>
                  <strong className="text-white block mt-0.5">
                    {ticket.ticket_type_name || 'Standard'} · {ticket.seat_label || 'GA'}
                  </strong>
                </div>
              </div>

              <div className="border-t border-dashed border-white/20 pt-5 flex flex-col items-center gap-3">
                <div className="p-3.5 rounded-2xl bg-white shadow-xl">
                  <QRCodeSVG value={qrPayload} size={156} level="M" />
                </div>
                <div className="text-center">
                  <div className="font-mono text-sm font-bold text-brand-fuchsia">
                    {ticket.ticket_code}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Booking #{booking?.id} · {statusPill.label}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => downloadTicketPass(qrRef.current, ticket, booking)}
                  className="btn-secondary text-xs"
                >
                  <Download className="w-4 h-4" />
                  Download Pass
                </button>
                <button
                  type="button"
                  onClick={() => printTicketPass(qrRef.current, ticket, booking)}
                  className="btn-primary text-xs"
                >
                  <Printer className="w-4 h-4" />
                  Print Pass
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
