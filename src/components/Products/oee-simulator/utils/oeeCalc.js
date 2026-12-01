/** Client-side OEE formulas — same logic as RIO EAM Production module. */

const clampPct = (n) => {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, n));
};

export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export function availabilityPercent(plannedMinutes, downtimeMinutes) {
  const planned = Number(plannedMinutes) || 0;
  if (planned <= 0) return 0;
  const down = Math.max(0, Number(downtimeMinutes) || 0);
  return clampPct(((planned - down) / planned) * 100);
}

/** Raw performance (may exceed 100% if ideal cycle / counts are optimistic). */
export function performancePercentRaw(idealCycleTime, actualProd, availableMinutes) {
  const avail = Number(availableMinutes) || 0;
  if (avail <= 0) return 0;
  const ideal = Number(idealCycleTime) || 0;
  const actual = Number(actualProd) || 0;
  if (ideal <= 0 || actual <= 0) return 0;
  return (ideal * actual) / avail * 100;
}

export function performancePercent(idealCycleTime, actualProd, availableMinutes) {
  return clampPct(performancePercentRaw(idealCycleTime, actualProd, availableMinutes));
}

export function qualityPercent(actualProd, defectiveProd) {
  const actual = Number(actualProd) || 0;
  if (actual <= 0) return 0;
  const defective = Math.max(0, Number(defectiveProd) || 0);
  return clampPct(((actual - defective) / actual) * 100);
}

export function oeePercent(availability, performance, quality) {
  return clampPct(
    ((Number(availability) || 0) / 100) *
      ((Number(performance) || 0) / 100) *
      ((Number(quality) || 0) / 100) *
      100
  );
}

function finiteOr(n, fallback = 0) {
  const v = Number(n);
  return Number.isFinite(v) ? v : fallback;
}

/**
 * Normalize shift inputs before OEE math.
 * - No silent 480 default when planned is 0/empty
 * - Clamp downtime to planned, scrap to actual, negatives to 0
 */
export function normalizeInputs(inputs = {}) {
  const planned = Math.max(0, finiteOr(inputs.plannedMinutes, 0));
  const downtimeRaw = Math.max(0, finiteOr(inputs.downtimeMinutes, 0));
  const downtime = planned > 0 ? Math.min(downtimeRaw, planned) : downtimeRaw;
  const actual = Math.max(0, finiteOr(inputs.actualProd, 0));
  const target = Math.max(0, finiteOr(inputs.targetProd, 0));
  const defective = Math.min(Math.max(0, finiteOr(inputs.defectiveProd, 0)), actual);
  const ideal = Math.max(0, finiteOr(inputs.idealCycleTime, 0));
  return {
    plannedMinutes: planned,
    downtimeMinutes: downtime,
    actualProd: actual,
    targetProd: target,
    defectiveProd: defective,
    idealCycleTime: ideal,
    warnings: {
      plannedMissing: !(Number(inputs.plannedMinutes) > 0),
      downtimeClamped: downtimeRaw > planned && planned > 0,
      scrapClamped: finiteOr(inputs.defectiveProd, 0) > actual,
      negativeCorrected:
        finiteOr(inputs.downtimeMinutes, 0) < 0 ||
        finiteOr(inputs.actualProd, 0) < 0 ||
        finiteOr(inputs.defectiveProd, 0) < 0 ||
        finiteOr(inputs.targetProd, 0) < 0,
    },
  };
}

export function computeFromInputs(inputs) {
  const n = normalizeInputs(inputs);
  const planned = n.plannedMinutes;
  const downtime = n.downtimeMinutes;
  const available = Math.max(0, planned - downtime);
  const actual = n.actualProd;
  const target = n.targetProd;
  const defective = n.defectiveProd;
  const ideal = n.idealCycleTime;
  const availability = availabilityPercent(planned, downtime);
  const performanceRaw = performancePercentRaw(ideal, actual, available);
  const performance = clampPct(performanceRaw);
  const quality = qualityPercent(actual, defective);
  const oee = oeePercent(availability, performance, quality);
  return {
    planned_minutes: round2(planned),
    downtime_minutes: round2(downtime),
    available_minutes: round2(available),
    availability: round2(availability),
    performance: round2(performance),
    performance_raw: round2(performanceRaw),
    performance_over_100: performanceRaw > 100.05,
    quality: round2(quality),
    oee: round2(oee),
    actual: round2(actual),
    target: round2(target),
    defective: round2(defective),
    good: round2(Math.max(0, actual - defective)),
    achievement_pct: target > 0 ? round2((actual / target) * 100) : null,
    scrap_rate: actual > 0 ? round2((defective / actual) * 100) : 0,
    warnings: n.warnings,
  };
}

export function toneForPct(n, good = 85, mid = 65) {
  const v = Number(n) || 0;
  if (v >= good) return 'good';
  if (v >= mid) return 'mid';
  return 'low';
}

/**
 * OEE score messaging bands for the landing console.
 * <70 Critical · 70–79 Needs Improvement · 80–89 Good · 90–100 Excellent
 */
export function getOeeScoreBand(oee) {
  const v = Number(oee) || 0;
  if (v >= 90) {
    return {
      key: 'excellent',
      emoji: '🔵',
      label: 'Excellent',
      range: '90–100%',
      tone: 'excellent',
      message:
        'Your machine is performing at excellent efficiency! Discover how RIO EAM can help you maintain this performance consistently. Book a demo!',
    };
  }
  if (v >= 80) {
    return {
      key: 'good',
      emoji: '🟢',
      label: 'Good',
      range: '80–89%',
      tone: 'good',
      message:
        'Your machine is performing well! Explore opportunities to further optimize production and increase efficiency. Book a demo!',
    };
  }
  if (v >= 70) {
    return {
      key: 'needs',
      emoji: '🟠',
      label: 'Needs Improvement',
      range: '70–79%',
      tone: 'mid',
      message:
        'Your machine has room for improvement. Discover how to reduce production losses and improve performance. Book a demo!',
    };
  }
  return {
    key: 'critical',
    emoji: '🔴',
    label: 'Critical',
    range: 'Below 70%',
    tone: 'low',
    message:
      "Your machine's OEE is low. Let us help you identify the issues and improve efficiency. Book a demo today!",
  };
}
