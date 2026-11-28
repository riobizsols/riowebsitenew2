/**
 * Mock plant data by industry for the public Production / OEE page.
 * Production & manufacturing sectors only — 3 assets each, client-side.
 */

function baselines(targetProd, plannedMinutes, profile = {}) {
  const t = targetProd;
  return {
    healthy: {
      downtimeMinutes: profile.healthyDown ?? Math.round(plannedMinutes * 0.06),
      actualProd: profile.healthyActual ?? Math.round(t * 0.95),
      defectiveProd: profile.healthyDef ?? Math.max(0, Math.round(t * 0.015)),
    },
    downtime: {
      downtimeMinutes: profile.downDown ?? Math.round(plannedMinutes * 0.22),
      actualProd: profile.downActual ?? Math.round(t * 0.68),
      defectiveProd: profile.downDef ?? Math.max(0, Math.round(t * 0.02)),
    },
    quality: {
      downtimeMinutes: profile.qualityDown ?? Math.round(plannedMinutes * 0.08),
      actualProd: profile.qualityActual ?? Math.round(t * 0.92),
      defectiveProd: profile.qualityDef ?? Math.max(1, Math.round(t * 0.09)),
    },
  };
}

function machine({ id, name, plannedMinutes = 480, idealCycleTime, targetProd, profile }) {
  return {
    id,
    name,
    plannedMinutes,
    idealCycleTime,
    targetProd,
    baselines: baselines(targetProd, plannedMinutes, profile),
  };
}

export const INDUSTRIES = [
  {
    id: 'automotive',
    label: 'Automotive & Engineering',
    tagline: 'Discrete manufacturing',
    blurb: 'CNC, presses, and welding robots — track Availability × Performance × Quality on the shop floor.',
    accent: '#0d9488',
    unitLabel: 'units',
    shiftLabel: '8-hour shift',
    lines: [
      {
        id: 'auto-shop',
        name: 'Machine Shop',
        machines: [
          machine({ id: 'cnc-01', name: 'CNC Machining Centre', idealCycleTime: 0.5, targetProd: 850 }),
          machine({ id: 'press-01', name: 'Hydraulic Press', idealCycleTime: 0.35, targetProd: 1200 }),
          machine({ id: 'weld-01', name: 'Welding Robot Cell', idealCycleTime: 0.8, targetProd: 520 }),
        ],
      },
    ],
  },
  {
    id: 'food',
    label: 'Food & Beverage',
    tagline: 'Filling & processing',
    blurb: 'Fryers, mixers, and fillers — simulate scrap, changeovers, and lost minutes on the line.',
    accent: '#c2410c',
    unitLabel: 'cases / packs',
    shiftLabel: '8-hour shift',
    lines: [
      {
        id: 'fb-line',
        name: 'Production Line',
        machines: [
          machine({ id: 'fry-01', name: 'Industrial Fryer', idealCycleTime: 0.4, targetProd: 1000 }),
          machine({ id: 'mix-01', name: 'Batch Mixer', idealCycleTime: 1.5, targetProd: 280 }),
          machine({ id: 'fill-01', name: 'Bottle / Pack Filler', idealCycleTime: 0.12, targetProd: 3600 }),
        ],
      },
    ],
  },
  {
    id: 'pharma',
    label: 'Pharmaceuticals & Medical Devices',
    tagline: 'GMP production lines',
    blurb: 'Tablet compression, capsule filling, blister packing — quality losses show up instantly in OEE.',
    accent: '#1d4ed8',
    unitLabel: 'tablets / packs',
    shiftLabel: '8-hour shift',
    lines: [
      {
        id: 'ph-line',
        name: 'Oral Solid Line',
        machines: [
          machine({ id: 'tab-01', name: 'Tablet Compression Press', idealCycleTime: 0.05, targetProd: 8500 }),
          machine({ id: 'cap-01', name: 'Capsule Filler', idealCycleTime: 0.08, targetProd: 5200 }),
          machine({ id: 'blister-01', name: 'Blister Packing Machine', idealCycleTime: 0.1, targetProd: 4200 }),
        ],
      },
    ],
  },
  {
    id: 'textile',
    label: 'Textile & Garment',
    tagline: 'Spinning & weaving',
    blurb: 'Carding, spinning, and weaving machines — measure real uptime across the mill floor.',
    accent: '#7c3aed',
    unitLabel: 'metres / kg',
    shiftLabel: '8-hour shift',
    lines: [
      {
        id: 'tx-line',
        name: 'Mill Floor',
        machines: [
          machine({ id: 'card-01', name: 'Carding Machine', idealCycleTime: 0.6, targetProd: 700 }),
          machine({ id: 'spin-01', name: 'Spinning Frame', idealCycleTime: 0.45, targetProd: 900 }),
          machine({ id: 'weave-01', name: 'Weaving Loom', idealCycleTime: 0.7, targetProd: 580 }),
        ],
      },
    ],
  },
  {
    id: 'metal',
    label: 'Metal, Steel & Building Materials',
    tagline: 'Heavy process plants',
    blurb: 'Furnaces, rolling mills, and casting — turn heat-to-finish losses into a clear OEE story.',
    accent: '#b45309',
    unitLabel: 'tonnes / pieces',
    shiftLabel: '8-hour shift',
    lines: [
      {
        id: 'metal-line',
        name: 'Hot Process Bay',
        machines: [
          machine({ id: 'furn-01', name: 'Melting Furnace', idealCycleTime: 2.5, targetProd: 160 }),
          machine({ id: 'roll-01', name: 'Rolling Mill', idealCycleTime: 1.2, targetProd: 340 }),
          machine({ id: 'cast-01', name: 'Casting Machine', idealCycleTime: 1.8, targetProd: 220 }),
        ],
      },
    ],
  },
  {
    id: 'electronics',
    label: 'Electronics & Electrical',
    tagline: 'PCB & assembly',
    blurb: 'SMT, PCB assembly, and soldering — catch stoppages and defect spikes before the board ships.',
    accent: '#0369a1',
    unitLabel: 'boards / units',
    shiftLabel: '8-hour shift',
    lines: [
      {
        id: 'elec-line',
        name: 'SMT Assembly',
        machines: [
          machine({ id: 'smt-01', name: 'SMT Placement Machine', idealCycleTime: 0.15, targetProd: 2800 }),
          machine({ id: 'pcb-01', name: 'PCB Assembly Station', idealCycleTime: 0.25, targetProd: 1600 }),
          machine({ id: 'solder-01', name: 'Reflow / Soldering Line', idealCycleTime: 0.2, targetProd: 2000 }),
        ],
      },
    ],
  },
  {
    id: 'plastics',
    label: 'Plastics & Packaging',
    tagline: 'Moulding & converting',
    blurb: 'Injection moulding, extruders, and sealing — dial scrap and downtime like a packaging plant.',
    accent: '#0f766e',
    unitLabel: 'pieces / packs',
    shiftLabel: '8-hour shift',
    lines: [
      {
        id: 'plas-line',
        name: 'Moulding Bay',
        machines: [
          machine({ id: 'inj-01', name: 'Injection Moulding Machine', idealCycleTime: 0.4, targetProd: 1000 }),
          machine({ id: 'ext-01', name: 'Extruder Line', idealCycleTime: 0.55, targetProd: 750 }),
          machine({ id: 'seal-01', name: 'Printing & Sealing Machine', idealCycleTime: 0.3, targetProd: 1400 }),
        ],
      },
    ],
  },
  {
    id: 'chemical',
    label: 'Chemical & Consumer Goods',
    tagline: 'Process & filling',
    blurb: 'Reactors, mixers, and fillers — model batch losses and line stoppages the way ops feels them.',
    accent: '#be185d',
    unitLabel: 'batches / litres',
    shiftLabel: '8-hour shift',
    lines: [
      {
        id: 'chem-line',
        name: 'Process & Fill Line',
        machines: [
          machine({ id: 'react-01', name: 'Chemical Reactor', idealCycleTime: 8, targetProd: 50 }),
          machine({ id: 'homo-01', name: 'Industrial Mixer / Homogenizer', idealCycleTime: 2, targetProd: 200 }),
          machine({ id: 'fill-cg-01', name: 'Filling Machine', idealCycleTime: 0.18, targetProd: 2400 }),
        ],
      },
    ],
  },
];

export const SCENARIOS = [
  {
    id: 'healthy',
    label: 'Healthy shift',
    hint: 'Baseline — solid A · P · Q',
  },
  {
    id: 'downtime',
    label: 'High downtime',
    hint: 'Breaks & stoppages spike',
  },
  {
    id: 'quality',
    label: 'Quality hit',
    hint: 'Scrap / rework climbs',
  },
];

export function getIndustry(id) {
  return INDUSTRIES.find((s) => s.id === id) || INDUSTRIES[0];
}

export function defaultMachineForIndustry(industry) {
  const line = industry?.lines?.[0];
  return { line, machine: line?.machines?.[0] };
}

export function inputsFromMachine(machine, scenarioId = 'healthy') {
  if (!machine) {
    return {
      plannedMinutes: 480,
      downtimeMinutes: 30,
      idealCycleTime: 1,
      targetProd: 100,
      actualProd: 90,
      defectiveProd: 2,
    };
  }
  const base =
    machine.baselines?.[scenarioId] || machine.baselines?.healthy || {};
  return {
    plannedMinutes: machine.plannedMinutes,
    idealCycleTime: machine.idealCycleTime,
    targetProd: machine.targetProd,
    downtimeMinutes: base.downtimeMinutes ?? 30,
    actualProd: base.actualProd ?? Math.round(machine.targetProd * 0.9),
    defectiveProd: base.defectiveProd ?? 0,
  };
}
