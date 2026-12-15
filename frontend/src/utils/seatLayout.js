/**
 * seatLayout.js
 * -------------
 * Generates a deterministic, event-specific venue seat map from an event's
 * `id` and `ticket_types[]` (VIP front, Premium middle, General back).
 *
 * Because FastAPI currently handles quantity-based ticket types, this generator
 * builds realistic seat rows whose statuses (`available`, `booked`, `held`) stay
 * proportional to each ticket type's `available_quantity`.
 */

// Simple seeded PRNG so each event always produces the same seat map on refresh
function createSeededRandom(seed) {
  let s = (Number(seed) || 1) * 9301 + 49297;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

export const TIER_COLORS = {
  VIP: {
    label: 'VIP Front',
    dot: 'bg-rose-500',
    ring: 'border-rose-400/70 bg-rose-500/20 text-rose-100 hover:bg-rose-500/35',
    hex: '#f43f5e',
  },
  Premium: {
    label: 'Premium Middle',
    dot: 'bg-violet-500',
    ring: 'border-violet-400/70 bg-violet-500/20 text-violet-100 hover:bg-violet-500/35',
    hex: '#8b5cf6',
  },
  General: {
    label: 'General Back',
    dot: 'bg-cyan-500',
    ring: 'border-cyan-400/70 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-500/35',
    hex: '#06b6d4',
  },
};

export function generateSeatLayout(event) {
  if (!event) return { rows: [], sections: [], totalSeats: 0 };

  const rand = createSeededRandom(event.id);
  const ticketTypes = [...(event.ticket_types || [])].sort((a, b) => b.price - a.price);

  const rowBlueprint = [];
  let rowIdx = 0;

  ticketTypes.forEach((tt) => {
    const exactQty = Math.max(0, Number(tt.total_quantity ?? tt.available_quantity ?? 0));
    const width = exactQty <= 16 ? Math.max(4, exactQty) : exactQty <= 40 ? 12 : 16;
    let remaining = exactQty;
    while (remaining > 0) {
      const count = Math.min(width, remaining);
      rowBlueprint.push({
        rowLabel: String.fromCharCode(65 + (rowIdx % 26)),
        count,
        tier: tt,
        curveOffset: Math.max(0, 12 - rowIdx * 2),
      });
      remaining -= count;
      rowIdx += 1;
    }
  });

  const rows = rowBlueprint.map((rowCfg) => {
    const seats = [];
    const tierName = rowCfg.tier.name;
    const availRatio = Math.min(
      1,
      (rowCfg.tier.available_quantity || 0) / Math.max(1, rowCfg.tier.total_quantity || rowCfg.tier.available_quantity || 1)
    );

    for (let num = 1; num <= rowCfg.count; num += 1) {
      const seatId = `${rowCfg.rowLabel}${num}`;
      const isAccessible =
        (rowCfg.rowLabel === 'C' || rowCfg.rowLabel === 'F') &&
        (num === 1 || num === rowCfg.count);

      let status = 'available';
      if ((rowCfg.tier.available_quantity || 0) <= 0) {
        status = 'booked';
      } else if (rand() > availRatio) {
        status = 'booked';
      }

      const isAisleAfter = rowCfg.count >= 4 && num === Math.floor(rowCfg.count / 2);
      const centerDist = Math.abs(num - (rowCfg.count + 1) / 2);
      const qualityScore = 100 - (rowCfg.rowLabel.charCodeAt(0) - 65) * 8 - centerDist * 3;

      seats.push({
        id: seatId,
        row: rowCfg.rowLabel,
        number: num,
        tierName,
        ticketTypeId: rowCfg.tier.id,
        price: rowCfg.tier.price,
        status,
        isAccessible,
        isAisleAfter,
        qualityScore,
      });
    }

    return {
      rowLabel: rowCfg.rowLabel,
      tierName,
      curveOffset: rowCfg.curveOffset,
      seats,
    };
  });

  return {
    rows,
    sections: ticketTypes,
    totalSeats: rows.reduce((sum, r) => sum + r.seats.length, 0),
  };
}
