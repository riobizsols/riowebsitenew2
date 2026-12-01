import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import {
  INDUSTRIES,
  SCENARIOS,
  getIndustry,
  defaultMachineForIndustry,
  inputsFromMachine,
} from './data/industries';
import {
  computeFromInputs,
  getOeeScoreBand,
  normalizeInputs,
  toneForPct,
} from './utils/oeeCalc';
import {
  validateFullName,
  validateCompany,
  validateEmail,
  firstFieldError,
  sanitizeNameInput,
  sanitizeCompanyInput,
} from '../eam-landing/utils/formValidation';
import { captureUtmParams } from '../eam-landing/utils/utm';
import {
  initCalendlyBookingListener,
  openCalendlyPopup,
} from '../eam-landing/utils/calendly';
import { savePendingLead, redirectToThankYou } from '../../../utils/landingThankYou';
import './OeeSimulatorApp.css';

const LANDING_PATH = '/eam-production';
const OEE_GUIDE_PDF = '/pdfs/rio-eam-oee-calculator-guide.pdf';
const OEE_GUIDE_TITLE = 'RIO EAM OEE Calculator Guide';
/** Same Calendly booking link used by “Book a 20-minute Demo” on EAM landings. */
const OEE_CALENDLY_URL =
  process.env.REACT_APP_CALENDLY_URL ||
  'https://calendly.com/tony-rozario-vs6w/30min';

function AnimatedNumber({ value, decimals = 1, suffix = '' }) {
  const [display, setDisplay] = useState(value);
  const prev = useRef(value);

  useEffect(() => {
    const from = prev.current;
    const to = value;
    prev.current = to;
    if (from === to) {
      setDisplay(to);
      return undefined;
    }
    let raf;
    const start = performance.now();
    const duration = 480;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - t) ** 3;
      setDisplay(from + (to - from) * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return (
    <>
      {display.toFixed(decimals)}
      {suffix}
    </>
  );
}

function Gauge({ pct, tone }) {
  const r = 54;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.min(100, Math.max(0, pct)) / 100) * c;
  return (
    <div className={`oee-gauge oee-gauge--${tone}`} aria-label={`OEE ${pct}%`}>
      <svg viewBox="0 0 140 140" className="oee-gauge-svg">
        <circle className="oee-gauge-track" cx="70" cy="70" r={r} />
        <circle
          className="oee-gauge-value"
          cx="70"
          cy="70"
          r={r}
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="oee-gauge-label">
        <span className="oee-gauge-pct">
          <AnimatedNumber value={pct} decimals={1} suffix="%" />
        </span>
        <span className="oee-gauge-caption">OEE</span>
      </div>
    </div>
  );
}

function MetricBar({ label, value, tone, formula }) {
  return (
    <div className={`oee-metric oee-metric--${tone}`}>
      <div className="oee-metric-head">
        <span>{label}</span>
        <strong>
          <AnimatedNumber value={value} decimals={1} suffix="%" />
        </strong>
      </div>
      <div className="oee-metric-track">
        <div className="oee-metric-fill" style={{ width: `${Math.min(100, value)}%` }} />
      </div>
      {formula ? <p className="oee-metric-formula">{formula}</p> : null}
    </div>
  );
}

const emptyLead = {
  fullName2: '',
  company2: '',
  email2: '',
  jobTitle: '',
};

function validateJobTitle(value) {
  const v = String(value || '').trim();
  if (!v) return 'Job title is required';
  if (v.length < 2) return 'Enter a valid job title';
  return '';
}

function LeadFormFields({
  lead,
  leadErrors,
  leadError,
  submitting,
  onLeadChange,
  onLeadSubmit,
  result,
  industry,
  machine,
  formIntent = 'guide',
  formRef,
}) {
  const isExpert = formIntent === 'expert';
  return (
    <form
      className="oee-sim-form"
      onSubmit={onLeadSubmit}
      noValidate
      ref={formRef}
      id="oee-lead-form"
    >
      {result ? (
        <p className="oee-sim-lead-snapshot oee-sim-form-full">
          Your score: <strong>{result.oee}% OEE</strong>
          {industry ? ` · ${industry.label}` : ''}
          {machine ? ` · ${machine.name}` : ''}
        </p>
      ) : null}
      <p className="oee-sim-form-intent oee-sim-form-full">
        {isExpert
          ? 'Talk to an expert — share your details and we’ll follow up.'
          : 'Download the free OEE Calculator Guide — share a few details below.'}
      </p>
      <label>
        <span>Full name</span>
        <input
          name="fullName2"
          value={lead.fullName2}
          onChange={onLeadChange}
          autoComplete="name"
          required
        />
        {leadErrors.fullName2 ? <em>{leadErrors.fullName2}</em> : null}
      </label>
      <label>
        <span>Work email</span>
        <input
          type="email"
          name="email2"
          value={lead.email2}
          onChange={onLeadChange}
          autoComplete="email"
          required
        />
        {leadErrors.email2 ? <em>{leadErrors.email2}</em> : null}
      </label>
      <label>
        <span>Company</span>
        <input
          name="company2"
          value={lead.company2}
          onChange={onLeadChange}
          autoComplete="organization"
          required
        />
        {leadErrors.company2 ? <em>{leadErrors.company2}</em> : null}
      </label>
      <label>
        <span>Job title</span>
        <input
          name="jobTitle"
          value={lead.jobTitle}
          onChange={onLeadChange}
          autoComplete="organization-title"
          required
        />
        {leadErrors.jobTitle ? <em>{leadErrors.jobTitle}</em> : null}
      </label>
      {leadError ? <p className="oee-sim-form-error">{leadError}</p> : null}
      <button
        type="submit"
        className="oee-sim-btn oee-sim-btn--primary oee-sim-form-submit"
        disabled={submitting}
      >
        {submitting
          ? isExpert
            ? 'Sending…'
            : 'Preparing guide…'
          : isExpert
            ? 'Talk to an expert'
            : 'Download free guide'}
      </button>
    </form>
  );
}

function ScoreFollowUp({
  onBookDemo,
  onTalkExpert,
  onDownloadGuide,
  formIntent,
  lead,
  leadErrors,
  leadError,
  submitting,
  onLeadChange,
  onLeadSubmit,
  result,
  industry,
  machine,
  formRef,
}) {
  return (
    <div className="oee-sim-followup">
      <div className="oee-sim-cta-row">
        <button
          type="button"
          className="oee-sim-cta-btn oee-sim-cta-btn--demo"
          onClick={onBookDemo}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path
              fill="currentColor"
              d="M19 4h-1V2h-2v2H8V2H6v2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2z"
            />
          </svg>
          Book a Demo
        </button>
        <button
          type="button"
          className={`oee-sim-cta-btn oee-sim-cta-btn--expert${formIntent === 'expert' ? ' is-active' : ''}`}
          onClick={onTalkExpert}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path
              fill="currentColor"
              d="M12 1a4 4 0 0 0-4 4v3H6.5A1.5 1.5 0 0 0 5 9.5v3A1.5 1.5 0 0 0 6.5 14H8v1a4 4 0 0 0 8 0v-1h1.5a1.5 1.5 0 0 0 1.5-1.5v-3A1.5 1.5 0 0 0 17.5 8H16V5a4 4 0 0 0-4-4zm-2 4a2 2 0 1 1 4 0v3h-4V5zm0 10v1a2 2 0 1 0 4 0v-1h-4z"
            />
          </svg>
          Talk to an Expert
        </button>
        <button
          type="button"
          className={`oee-sim-cta-btn oee-sim-cta-btn--guide${formIntent === 'guide' ? ' is-active' : ''}`}
          onClick={onDownloadGuide}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path
              fill="currentColor"
              d="M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zm4 18H6V4h7v5h5v11zm-5.5-3.5L16 13h-2.5V9h-3v4H8l3.5 3.5z"
            />
          </svg>
          Discover How to Boost OEE
        </button>
      </div>
      {formIntent ? (
        <LeadFormFields
          lead={lead}
          leadErrors={leadErrors}
          leadError={leadError}
          submitting={submitting}
          onLeadChange={onLeadChange}
          onLeadSubmit={onLeadSubmit}
          result={result}
          industry={industry}
          machine={machine}
          formIntent={formIntent}
          formRef={formRef}
        />
      ) : null}
    </div>
  );
}

function OeeScoreBadge({ band }) {
  if (!band || band.key === 'needs') return null;
  return (
    <div className={`oee-sim-console-badge oee-sim-console-badge--${band.key}`}>
      <span aria-hidden="true">{band.emoji}</span> {band.label}
    </div>
  );
}

function OeeScoreMessage({ band, performanceOver100 }) {
  if (!band) return null;
  return (
    <div className={`oee-sim-score-msg oee-sim-score-msg--${band.key}`}>
      <p className="oee-sim-score-msg-title">
        <span aria-hidden="true">{band.emoji}</span>
        <strong>
          {band.label}
          <span className="oee-sim-score-msg-range"> ({band.range})</span>
        </strong>
      </p>
      <p className="oee-sim-score-msg-body">{band.message}</p>
      {performanceOver100 ? (
        <p className="oee-sim-score-msg-note">
          Performance math exceeds 100% — check ideal cycle time or actual counts.
        </p>
      ) : null}
    </div>
  );
}

export default function OeeSimulatorApp() {
  const [industryId, setIndustryId] = useState(null);
  const [lineId, setLineId] = useState('');
  const [machineId, setMachineId] = useState('');
  const [scenarioId, setScenarioId] = useState('healthy');
  const [inputs, setInputs] = useState(null);
  const [publishedInputs, setPublishedInputs] = useState(null);
  const [phase, setPhase] = useState('idle'); // idle | setup | results
  const [setupModalOpen, setSetupModalOpen] = useState(false);
  const [lead, setLead] = useState(emptyLead);
  const [leadErrors, setLeadErrors] = useState({});
  const [leadError, setLeadError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formIntent, setFormIntent] = useState(null); // null | guide | expert
  const resultsRef = useRef(null);
  const modalResultsRef = useRef(null);
  const formRef = useRef(null);
  const pendingScrollToResults = useRef(false);
  const setupOpen = Boolean(setupModalOpen && industryId && inputs);

  const industry = industryId ? getIndustry(industryId) : null;

  const line = useMemo(
    () => industry?.lines?.find((l) => l.id === lineId) || industry?.lines?.[0],
    [industry, lineId]
  );

  const machine = useMemo(
    () => line?.machines?.find((m) => m.id === machineId) || line?.machines?.[0],
    [line, machineId]
  );

  useEffect(() => {
    if (!industry) return;
    const { line: dLine, machine: dMachine } = defaultMachineForIndustry(industry);
    setLineId(dLine?.id || '');
    setMachineId(dMachine?.id || '');
    setScenarioId('healthy');
    setInputs(inputsFromMachine(dMachine, 'healthy'));
  }, [industryId]); // eslint-disable-line react-hooks/exhaustive-deps

  const result = useMemo(
    () => (publishedInputs ? computeFromInputs(publishedInputs) : null),
    [publishedInputs]
  );
  const oeeBand = result ? getOeeScoreBand(result.oee) : null;
  const oeeTone = oeeBand?.tone || 'mid';

  useEffect(() => {
    if (!pendingScrollToResults.current || !result) return;

    const timer = window.setTimeout(() => {
      pendingScrollToResults.current = false;
      const target = modalResultsRef.current || resultsRef.current;
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [result, setupOpen]);

  useEffect(() => {
    initCalendlyBookingListener();
  }, []);

  useEffect(() => {
    if (!setupOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [setupOpen]);

  const resetLeadOffer = () => {
    setFormIntent(null);
    setLeadError('');
    setLeadErrors({});
  };

  const scrollToLeadForm = () => {
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 50);
  };

  const onBookDemo = () => {
    openCalendlyPopup(captureUtmParams(), OEE_CALENDLY_URL);
  };

  const onTalkExpert = () => {
    setFormIntent('expert');
    scrollToLeadForm();
  };

  const onDownloadGuide = () => {
    setFormIntent('guide');
    scrollToLeadForm();
  };

  const pickIndustry = (id) => {
    const next = getIndustry(id);
    const { line: dLine, machine: dMachine } = defaultMachineForIndustry(next);
    setPhase('setup');
    setSetupModalOpen(true);
    resetLeadOffer();
    setPublishedInputs(null);
    setIndustryId(id);
    setLineId(dLine?.id || '');
    setMachineId(dMachine?.id || '');
    setScenarioId('healthy');
    setInputs(inputsFromMachine(dMachine, 'healthy'));
  };

  const closeSetupModal = () => {
    setSetupModalOpen(false);
    setPhase(publishedInputs ? 'results' : 'idle');
  };

  const openSetupModal = () => {
    setPhase('setup');
    setSetupModalOpen(true);
  };

  const publishInputs = (nextInputs) => {
    const normalized = normalizeInputs(nextInputs || {});
    const published = {
      plannedMinutes: normalized.plannedMinutes,
      downtimeMinutes: normalized.downtimeMinutes,
      actualProd: normalized.actualProd,
      targetProd: normalized.targetProd,
      defectiveProd: normalized.defectiveProd,
      idealCycleTime: normalized.idealCycleTime,
    };
    setInputs(published);
    setPublishedInputs(published);
  };

  const applyScenario = (id) => {
    if (!machine) return;
    setScenarioId(id);
    const next = inputsFromMachine(machine, id);
    setInputs(next);
    // Keep live console in sync when scenario changes after a run
    setPublishedInputs((prev) => (prev ? next : null));
  };

  const selectLine = (id) => {
    if (!industry) return;
    const nextLine = industry.lines.find((l) => l.id === id) || industry.lines[0];
    const nextMachine = nextLine?.machines?.[0];
    setLineId(nextLine?.id || '');
    setMachineId(nextMachine?.id || '');
    setScenarioId('healthy');
    const next = inputsFromMachine(nextMachine, 'healthy');
    setInputs(next);
    // Clear stale score when machine/line changes
    setPublishedInputs(null);
    setPhase('setup');
    resetLeadOffer();
  };

  const selectMachine = (id) => {
    const nextMachine = line?.machines?.find((m) => m.id === id) || line?.machines?.[0];
    setMachineId(nextMachine?.id || '');
    setScenarioId('healthy');
    const next = inputsFromMachine(nextMachine, 'healthy');
    setInputs(next);
    setPublishedInputs(null);
    setPhase('setup');
    resetLeadOffer();
  };

  const parseInputValue = (key, raw) => {
    const text = String(raw ?? '').trim();
    // Allow clearing the field while typing (avoid sticky leading "0" → "0480")
    if (text === '') return '';
    if (key === 'idealCycleTime') {
      if (!/^\d*\.?\d*$/.test(text)) return null;
      const n = Number(text);
      return Number.isFinite(n) ? text : null;
    }
    // Strip leading zeros for whole-number fields ("0480" → "480")
    const cleaned = text.replace(/^0+(?=\d)/, '');
    if (!/^\d*$/.test(cleaned)) return null;
    if (cleaned === '') return 0;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  };

  const updateInput = (key, raw) => {
    const parsed = parseInputValue(key, raw);
    if (parsed === null) return;
    setInputs((prev) => {
      const merged = { ...prev, [key]: parsed };
      // Keep draft empty string in the field; only normalize numeric values for live score
      const forMath = {
        ...merged,
        plannedMinutes: merged.plannedMinutes === '' ? 0 : Number(merged.plannedMinutes) || 0,
        downtimeMinutes: merged.downtimeMinutes === '' ? 0 : Number(merged.downtimeMinutes) || 0,
        actualProd: merged.actualProd === '' ? 0 : Number(merged.actualProd) || 0,
        targetProd: merged.targetProd === '' ? 0 : Number(merged.targetProd) || 0,
        defectiveProd: merged.defectiveProd === '' ? 0 : Number(merged.defectiveProd) || 0,
        idealCycleTime:
          merged.idealCycleTime === '' ? 0 : Number(merged.idealCycleTime) || 0,
      };
      const normalized = normalizeInputs(forMath);
      setPublishedInputs((prevPub) =>
        prevPub
          ? {
              plannedMinutes: normalized.plannedMinutes,
              downtimeMinutes: normalized.downtimeMinutes,
              actualProd: normalized.actualProd,
              targetProd: normalized.targetProd,
              defectiveProd: normalized.defectiveProd,
              idealCycleTime: normalized.idealCycleTime,
            }
          : null
      );
      return merged;
    });
    setScenarioId('custom');
  };

  const commitInput = (key) => {
    setInputs((prev) => {
      if (!prev) return prev;
      const normalized = normalizeInputs({
        ...prev,
        plannedMinutes: prev.plannedMinutes === '' ? 0 : prev.plannedMinutes,
        downtimeMinutes: prev.downtimeMinutes === '' ? 0 : prev.downtimeMinutes,
        actualProd: prev.actualProd === '' ? 0 : prev.actualProd,
        targetProd: prev.targetProd === '' ? 0 : prev.targetProd,
        defectiveProd: prev.defectiveProd === '' ? 0 : prev.defectiveProd,
        idealCycleTime: prev.idealCycleTime === '' ? 0 : prev.idealCycleTime,
      });
      const next = {
        plannedMinutes: normalized.plannedMinutes,
        downtimeMinutes: normalized.downtimeMinutes,
        actualProd: normalized.actualProd,
        targetProd: normalized.targetProd,
        defectiveProd: normalized.defectiveProd,
        idealCycleTime: normalized.idealCycleTime,
      };
      setPublishedInputs((prevPub) => (prevPub ? next : null));
      return { ...prev, ...next };
    });
  };

  const runBoard = () => {
    if (!inputs) return;
    pendingScrollToResults.current = true;
    publishInputs(inputs);
    setPhase('results');
    setSetupModalOpen(true);
    setFormIntent(null);
  };

  const validateLead = (form) => ({
    fullName2: validateFullName(form.fullName2),
    company2: validateCompany(form.company2),
    email2: validateEmail(form.email2),
    jobTitle: validateJobTitle(form.jobTitle),
  });

  const onLeadChange = (e) => {
    const { name, value } = e.target;
    let next = value;
    if (name === 'fullName2' || name === 'jobTitle') next = sanitizeNameInput(value);
    if (name === 'company2') next = sanitizeCompanyInput(value);
    setLead((prev) => ({ ...prev, [name]: next }));
    if (leadErrors[name]) {
      setLeadErrors((prev) => ({
        ...prev,
        [name]: validateLead({ ...lead, [name]: next })[name],
      }));
    }
  };

  const onLeadSubmit = (e) => {
    e.preventDefault();
    const errors = validateLead(lead);
    setLeadErrors(errors);
    const first = firstFieldError(errors);
    if (first) {
      setLeadError(first);
      return;
    }
    setLeadError('');

    const simSummary = result
      ? `OEE sim | industry=${industry?.label || '-'} | line=${line?.name || '-'} | machine=${machine?.name || '-'} | OEE=${result.oee}% A=${result.availability}% P=${result.performance}% Q=${result.quality}% | downtime=${result.downtime_minutes}m actual=${result.actual} defective=${result.defective}`
      : 'OEE sim | no run yet';

    const isExpert = formIntent === 'expert';
    const payload = {
      fullName2: lead.fullName2,
      company2: lead.company2,
      email2: lead.email2,
      jobTitle: lead.jobTitle.trim(),
      phone2: '',
      industry: industry?.label || 'Manufacturing',
      country2: 'India',
      sites: '1',
      assets: '100-500',
      product: 'EAM Production OEE',
      request_type: isExpert ? 'demo' : 'guide',
      message: [
        isExpert
          ? 'Requested: Talk to an OEE / Production expert'
          : `Requested: ${OEE_GUIDE_TITLE}`,
        `Job title: ${lead.jobTitle.trim()}`,
        simSummary,
      ].join('\n'),
      ...captureUtmParams(),
      landing_page: typeof window !== 'undefined' ? window.location.href : '',
      referrer: typeof document !== 'undefined' ? document.referrer : '',
    };

    setSubmitting(true);
    try {
      savePendingLead({
        ...payload,
        trackingEvent: isExpert ? 'eam_oee_talk_expert' : 'eam_oee_guide_download',
        ...(isExpert
          ? {}
          : {
              guideDownloadUrl: OEE_GUIDE_PDF,
              guideDownloadTitle: OEE_GUIDE_TITLE,
            }),
      });
      redirectToThankYou(LANDING_PATH);
    } catch (err) {
      console.error(err);
      setLeadError(
        isExpert
          ? 'Unable to send your request right now. Please try again.'
          : 'Unable to prepare your guide right now. Please try again.'
      );
      setSubmitting(false);
    }
  };

  const followUpProps = {
    onBookDemo,
    onTalkExpert,
    onDownloadGuide,
    formIntent,
    lead,
    leadErrors,
    leadError,
    submitting,
    onLeadChange,
    onLeadSubmit,
    result,
    industry,
    machine,
    formRef,
  };

  const stepIndex = !industry ? 1 : phase === 'results' ? 3 : 2;

  return (
    <div className="oee-sim">
      <Helmet>
        <title>Production OEE | RIO EAM | Riobizsols</title>
        <meta
          name="description"
          content="Interactive Production OEE experience for automotive, food, pharma, textile, metal, electronics, plastics and chemicals. Dial Availability, Performance and Quality and watch the score move live."
        />
        <link rel="canonical" href={`https://riobizsols.com${LANDING_PATH}`} />
        <meta property="og:title" content="Production OEE | RIO EAM" />
        <meta
          property="og:description"
          content="Pick an industry, tune the shift, and watch OEE respond in real time — Availability × Performance × Quality."
        />
        <meta property="og:url" content={`https://riobizsols.com${LANDING_PATH}`} />
      </Helmet>

      <section className="oee-sim-hero">
        <div className="oee-sim-hero-glow" aria-hidden="true" />
        <div className="oee-sim-hero-inner">
          <p className="oee-sim-kicker">RIO EAM · Production</p>
          <h1 className="oee-sim-title">
            Make OEE move
            <span> with every input you change.</span>
          </h1>
          <p className="oee-sim-lead">
            Choose an industry, set up the shift, then reveal Availability,
            Performance and Quality as one OEE score — the way Production works
            inside RIO EAM.
          </p>
          <div className="oee-sim-hero-actions">
            <a className="oee-sim-btn oee-sim-btn--primary" href="#industries">
              Pick an industry
            </a>
          </div>
          <ul className="oee-sim-proof">
            <li>Step through line, machine and shift inputs</li>
            <li>Reveal OEE when you are ready</li>
            <li>Compare healthy vs downtime vs quality hits</li>
          </ul>
        </div>
      </section>

      <section className="oee-sim-industries" id="industries">
        <div className="oee-sim-section-head">
          <p className="oee-sim-step-label">Step 1</p>
          <h2>Pick your industry</h2>
          <p>Tap an industry to load matching lines and machines.</p>
        </div>
        <div className="oee-sim-industry-grid">
          {INDUSTRIES.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`oee-sim-industry-card${industryId === s.id ? ' is-active' : ''}`}
              style={{ '--industry-accent': s.accent }}
              onClick={() => pickIndustry(s.id)}
            >
              <span className="oee-sim-industry-label">{s.label}</span>
              <span className="oee-sim-industry-tag">{s.tagline}</span>
              <span className="oee-sim-industry-blurb">{s.blurb}</span>
            </button>
          ))}
        </div>
      </section>

      {industry && phase === 'idle' ? (
        <div className="oee-sim-resume">
          <p>
            <strong>{industry.label}</strong> is selected — continue setting up
            the shift when you are ready.
          </p>
          <button type="button" className="oee-sim-btn oee-sim-btn--primary" onClick={openSetupModal}>
            Continue setup
          </button>
        </div>
      ) : null}

      {setupOpen ? (
        <div
          className="oee-sim-setup-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="oee-setup-title"
        >
          <button
            type="button"
            className="oee-sim-setup-modal-backdrop"
            aria-label="Close setup"
            onClick={closeSetupModal}
          />
          <div className="oee-sim-setup-modal-panel" id="simulator">
            <button
              type="button"
              className="oee-sim-modal-close oee-sim-setup-modal-close"
              onClick={closeSetupModal}
              aria-label="Close setup"
            >
              ×
            </button>

            <div className="oee-sim-setup-modal-scroll">
            <div className="oee-sim-section-head">
              <p className="oee-sim-step-label">Step 2</p>
              <h2 id="oee-setup-title">Set up the {industry.label} shift</h2>
              <p>
                {industry.shiftLabel}. Choose the line and machine, tune the
                numbers, then run the board to see OEE.
              </p>
            </div>

            <div className="oee-sim-progress" aria-hidden="true">
              <span className={stepIndex >= 1 ? 'is-done' : ''}>Industry</span>
              <span className={stepIndex >= 2 ? 'is-done' : ''}>Setup</span>
              <span className={stepIndex >= 3 ? 'is-done' : ''}>Results</span>
            </div>

            <div
              className={`oee-sim-board oee-sim-board--setup${result ? ' has-results' : ''}`}
              style={industry ? { '--industry-accent': industry.accent } : undefined}
            >
              <aside className="oee-sim-controls">
                <p className="oee-sim-panel-label">Shift controls</p>
                <div className="oee-sim-setup-grid">
                  <label className="oee-sim-field">
                    <span>Production line</span>
                    <select value={line?.id || ''} onChange={(e) => selectLine(e.target.value)}>
                      {industry.lines.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="oee-sim-field">
                    <span>Machine / asset</span>
                    <select
                      value={machine?.id || ''}
                      onChange={(e) => selectMachine(e.target.value)}
                    >
                      {(line?.machines || []).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="oee-sim-scenarios">
                  <span className="oee-sim-field-label">Quick scenarios</span>
                  <div className="oee-sim-scenario-row">
                    {SCENARIOS.map((sc) => (
                      <button
                        key={sc.id}
                        type="button"
                        className={`oee-sim-chip${scenarioId === sc.id ? ' is-active' : ''}`}
                        onClick={() => applyScenario(sc.id)}
                        title={sc.hint}
                      >
                        {sc.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="oee-sim-inputs">
                  <label className="oee-sim-field">
                    <span>
                      Planned time <em>min</em>
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={inputs.plannedMinutes === '' || inputs.plannedMinutes == null ? '' : inputs.plannedMinutes}
                      onChange={(e) => updateInput('plannedMinutes', e.target.value)}
                      onBlur={() => commitInput('plannedMinutes')}
                      onFocus={(e) => e.target.select()}
                    />
                  </label>
                  <label className="oee-sim-field">
                    <span>
                      Downtime <em>min</em>
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={inputs.downtimeMinutes === '' || inputs.downtimeMinutes == null ? '' : inputs.downtimeMinutes}
                      onChange={(e) => updateInput('downtimeMinutes', e.target.value)}
                      onBlur={() => commitInput('downtimeMinutes')}
                      onFocus={(e) => e.target.select()}
                    />
                  </label>
                  <label className="oee-sim-field">
                    <span>
                      Actual output <em>{industry.unitLabel}</em>
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={inputs.actualProd === '' || inputs.actualProd == null ? '' : inputs.actualProd}
                      onChange={(e) => updateInput('actualProd', e.target.value)}
                      onBlur={() => commitInput('actualProd')}
                      onFocus={(e) => e.target.select()}
                    />
                  </label>
                  <label className="oee-sim-field">
                    <span>
                      Target output <em>{industry.unitLabel}</em>
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={inputs.targetProd === '' || inputs.targetProd == null ? '' : inputs.targetProd}
                      onChange={(e) => updateInput('targetProd', e.target.value)}
                      onBlur={() => commitInput('targetProd')}
                      onFocus={(e) => e.target.select()}
                    />
                  </label>
                  <label className="oee-sim-field">
                    <span>
                      Defective / scrap <em>{industry.unitLabel}</em>
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={inputs.defectiveProd === '' || inputs.defectiveProd == null ? '' : inputs.defectiveProd}
                      onChange={(e) => updateInput('defectiveProd', e.target.value)}
                      onBlur={() => commitInput('defectiveProd')}
                      onFocus={(e) => e.target.select()}
                    />
                  </label>
                  <label className="oee-sim-field">
                    <span>
                      Ideal cycle time <em>min/unit</em>
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={inputs.idealCycleTime === '' || inputs.idealCycleTime == null ? '' : inputs.idealCycleTime}
                      onChange={(e) => updateInput('idealCycleTime', e.target.value)}
                      onBlur={() => commitInput('idealCycleTime')}
                      onFocus={(e) => e.target.select()}
                    />
                  </label>
                </div>

                <div className="oee-sim-setup-summary">
                  <p>
                    <strong>{machine?.name}</strong>
                    <span> on {line?.name}</span>
                  </p>
                  <p className="oee-sim-setup-hint">
                    Tune the shift, then run the board to unlock the live OEE
                    console.
                  </p>
                  <button
                    type="button"
                    className="oee-sim-btn oee-sim-btn--primary oee-sim-run-btn"
                    onClick={runBoard}
                  >
                    {result ? 'Recalculate OEE →' : 'Run the board →'}
                  </button>
                </div>
              </aside>

              {result ? (
                <div
                  className="oee-sim-console oee-sim-results--reveal"
                  ref={modalResultsRef}
                >
                  <div className="oee-sim-console-head">
                    <div>
                      <p className="oee-sim-step-label">Live console</p>
                      <h2>OEE for {machine?.name}</h2>
                      <p className="oee-sim-console-sub">
                        {line?.name} · {industry.label} · A × P × Q
                      </p>
                    </div>
                    <OeeScoreBadge band={oeeBand} />
                  </div>

                  <div className="oee-sim-console-hero">
                    <Gauge pct={result.oee} tone={oeeTone} />
                    <div className="oee-sim-headline">
                      <OeeScoreMessage
                        band={oeeBand}
                        performanceOver100={result.performance_over_100}
                      />
                      <div className="oee-sim-console-formula">
                        <span>{result.availability}% A</span>
                        <span>×</span>
                        <span>{result.performance}% P</span>
                        <span>×</span>
                        <span>{result.quality}% Q</span>
                        <span>=</span>
                        <strong>{result.oee}% OEE</strong>
                      </div>
                    </div>
                  </div>

                  <ScoreFollowUp {...followUpProps} />

                  <div className="oee-sim-apq oee-sim-apq--tiles">
                    <MetricBar
                      label="Availability"
                      value={result.availability}
                      tone={toneForPct(result.availability)}
                      formula={`(Planned − Downtime) ÷ Planned · ${result.available_minutes} min available`}
                    />
                    <MetricBar
                      label="Performance"
                      value={result.performance}
                      tone={toneForPct(result.performance)}
                      formula={
                        result.performance_over_100
                          ? `Raw ${result.performance_raw}% (capped at 100% for OEE) · check ideal cycle`
                          : 'Ideal cycle × Actual ÷ Available time'
                      }
                    />
                    <MetricBar
                      label="Quality"
                      value={result.quality}
                      tone={toneForPct(result.quality)}
                      formula={`Good ÷ Actual · ${result.good} good · ${result.scrap_rate}% scrap`}
                    />
                  </div>

                  <div className="oee-sim-stat-grid oee-sim-stat-grid--wide">
                    <div className="oee-sim-stat">
                      <span>Downtime</span>
                      <strong>{result.downtime_minutes} min</strong>
                    </div>
                    <div className="oee-sim-stat">
                      <span>Achievement</span>
                      <strong>
                        {result.achievement_pct == null ? 'N/A' : `${result.achievement_pct}%`}
                      </strong>
                    </div>
                    <div className="oee-sim-stat">
                      <span>Actual / Target</span>
                      <strong>
                        {result.actual} / {result.target}
                      </strong>
                    </div>
                    <div className="oee-sim-stat">
                      <span>Available time</span>
                      <strong>{result.available_minutes} min</strong>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="oee-sim-console oee-sim-console--empty">
                  <p className="oee-sim-step-label">Awaiting run</p>
                  <h3>OEE console</h3>
                  <p>
                    Set line, machine and shift inputs on the left, then run the
                    board. Availability, Performance, Quality and OEE unlock
                    here.
                  </p>
                </div>
              )}
            </div>
            </div>
          </div>
        </div>
      ) : null}

      {industry && inputs && result && !setupOpen ? (
        <section className="oee-sim-results-section" id="results" ref={resultsRef}>
          <div className="oee-sim-section-head">
            <p className="oee-sim-step-label">Step 3</p>
            <h2>Your OEE result</h2>
            <p>
              Availability × Performance × Quality for {machine?.name}. Open the
              console again to retune and recalculate.
            </p>
            <button
              type="button"
              className="oee-sim-btn oee-sim-btn--primary oee-sim-adjust-btn"
              onClick={openSetupModal}
            >
              Open live console
            </button>
          </div>

          <div
            className="oee-sim-console oee-sim-console--page oee-sim-results--reveal"
            style={{ '--industry-accent': industry.accent }}
          >
            <div className="oee-sim-console-head">
              <div>
                <p className="oee-sim-step-label">Saved board</p>
                <h2>OEE for {machine?.name}</h2>
                <p className="oee-sim-console-sub">
                  {line?.name} · {industry.label}
                </p>
              </div>
              <OeeScoreBadge band={oeeBand} />
            </div>
            <div className="oee-sim-console-hero">
              <Gauge pct={result.oee} tone={oeeTone} />
              <div className="oee-sim-headline">
                <OeeScoreMessage
                  band={oeeBand}
                  performanceOver100={result.performance_over_100}
                />
                <div className="oee-sim-console-formula">
                  <span>{result.availability}% A</span>
                  <span>×</span>
                  <span>{result.performance}% P</span>
                  <span>×</span>
                  <span>{result.quality}% Q</span>
                  <span>=</span>
                  <strong>{result.oee}% OEE</strong>
                </div>
              </div>
            </div>
            <ScoreFollowUp {...followUpProps} />
            <div className="oee-sim-apq oee-sim-apq--tiles">
              <MetricBar
                label="Availability"
                value={result.availability}
                tone={toneForPct(result.availability)}
                formula={`(Planned − Downtime) ÷ Planned · ${result.available_minutes} min available`}
              />
              <MetricBar
                label="Performance"
                value={result.performance}
                tone={toneForPct(result.performance)}
                formula={
                  result.performance_over_100
                    ? `Raw ${result.performance_raw}% (capped at 100% for OEE) · check ideal cycle`
                    : 'Ideal cycle × Actual ÷ Available time'
                }
              />
              <MetricBar
                label="Quality"
                value={result.quality}
                tone={toneForPct(result.quality)}
                formula={`Good ÷ Actual · ${result.good} good · ${result.scrap_rate}% scrap`}
              />
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
