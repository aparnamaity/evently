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
  const ticketTypes = event.ticket_types || [];

  const findTier = (name, fallbackPrice) =>
    ticketTypes.find((t) => t.name.toLowerCase() === name.toLowerCase()) || {
      id: `${event.id}-${name}`,
      name,
      price: fallbackPrice,
      available_quantity: 20,
    };

  const vipType = findTier('VIP', 3999);
  const premiumType = findTier('Premium', 2199);
  const generalType = findTier('General', 999);

  // Venue configuration: curved stage at top -> VIP (A-B) -> Premium (C-E) -> General (F-H)
  const rowBlueprint = [
    { rowLabel: 'A', count: 10, tier: vipType, curveOffset: 12 },
    { rowLabel: 'B', count: 12, tier: vipType, curveOffset: 8 },
    { rowLabel: 'C', count: 14, tier: premiumType, curveOffset: 6 },
    { rowLabel: 'D', count: 14, tier: premiumType, curveOffset: 4 },
    { rowLabel: 'E', count: 14, tier: premiumType, curveOffset: 2 },
    { rowLabel: 'F', count: 16, tier: generalType, curveOffset: 0 },
    { rowLabel: 'G', count: 16, tier: generalType, curveOffset: 0 },
    { rowLabel: 'H', count: 16, tier: generalType, curveOffset: 0 },
  ];

  // Track how many available seats remain per tier so Sold Out tiers actually show 0 available seats
  const tierRemainingCap = {
    VIP: vipType.available_quantity,
    Premium: premiumType.available_quantity,
    General: generalType.available_quantity,
  };

  // Pre-count seats per tier to decide realistic booked ratio
  const tierSeatCounts = rowBlueprint.reduce((acc, r) => {
    acc[r.tier.name] = (acc[r.tier.name] || 0) + r.count;
    return acc;
  }, {});

  const rows = rowBlueprint.map((rowCfg) => {
    const seats = [];
    const tierName = rowCfg.tier.name;
    const totalInTier = tierSeatCounts[tierName] || 20;
    const availRatio = Math.min(1, (tierRemainingCap[tierName] || 0) / totalInTier);

    for (let num = 1; num <= rowCfg.count; num += 1) {
      const seatId = `${rowCfg.rowLabel}${num}`;
      // Place accessible seats on outer aisle positions in rows C and F
      const isAccessible =
        (rowCfg.rowLabel === 'C' || rowCfg.rowLabel === 'F') &&
        (num === 1 || num === rowCfg.count);

      // Determine seat state deterministically
      let status = 'available';
      if (tierRemainingCap[tierName] <= 0) {
        status = 'booked';
      } else {
        const roll = rand();
        if (roll > availRatio + 0.15) {
          status = 'booked';
        } else if (roll > availRatio + 0.05) {
          status = 'held';
        }
      }

      // Add a center aisle gap for realism
      const isAisleAfter = num === Math.floor(rowCfg.count / 2);

      // Score used by "Best available" algorithm: center seats closer to stage score higher
      const centerDist = Math.abs(num - (rowCfg.count + 1) / 2);
      const rowWeight = rowCfg.rowLabel.charCodeAt(0) - 65;
      const qualityScore = 100 - rowWeight * 10 - centerDist * 3;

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
    sections: [vipType, premiumType, generalType],
    totalSeats: rows.reduce((sum, r) => sum + r.seats.length, 0),
  };
}
