'use client';

/**
 * Investor Profile (/investor/profile)
 * Wires GET/PUT /api/v1/matching/me/profile.
 * Investor adds ticket_min and ticket_max (PKR); client-side validation: max >= min.
 * Pattern: auth gating with const { isLoading: authLoading } = useAuth(),
 * pass the token, derive loading during render, no setState in effect bodies.
 * FR-23 (investor slice).
 */

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { PageHeader } from '@/components/layout/PageHeader';
import { Input, Textarea, Select, Button, Spinner, ConsentBox, ProfileVerificationCard, DossierStrip } from '@/components/ui';
import { AlertCircleIcon } from '@/components/ui/icons';
import { api, ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import type {
  EcosystemProfileRead,
  EcosystemProfileWrite,
  TalentAvailability,
} from '@/types/talent';
import type { ProfileVerificationRead } from '@/types/verification';
import styles from './InvestorProfile.module.css';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const SECTOR_OPTIONS = [
  { value: 'fintech', label: 'Fintech' },
  { value: 'edtech', label: 'Edtech' },
  { value: 'healthtech', label: 'Healthtech' },
  { value: 'saas', label: 'SaaS' },
  { value: 'aiml', label: 'AI/ML' },
  { value: 'ecommerce', label: 'E-commerce tech' },
  { value: 'agritech', label: 'Agritech' },
];

// Allowed stages values: exactly these strings from the backend Literal["idea","mvp","growth","scaling"]
const STAGE_OPTIONS = [
  { value: 'idea', label: 'Idea' },
  { value: 'mvp', label: 'MVP / Prototype' },
  { value: 'growth', label: 'Early growth' },
  { value: 'scaling', label: 'Scaling' },
];

const AVAILABILITY_OPTIONS = [
  { value: 'open', label: 'Open to new deals' },
  { value: 'limited', label: 'Limited capacity' },
  { value: 'closed', label: 'Closed / Not investing' },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function parsePkrInput(value: string): number | null {
  const stripped = value.replace(/,/g, '').trim();
  if (stripped === '') return null;
  const n = parseFloat(stripped);
  return isNaN(n) ? null : n;
}

function formatPkrDisplay(value: number | null): string {
  if (value === null) return '';
  return value.toLocaleString('en-PK');
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------

export default function InvestorProfilePage() {
  const { isLoading: authLoading } = useAuth();

  // Loaded data
  const [ecosystemProfile, setEcosystemProfile] = useState<EcosystemProfileRead | null>(null);
  const [verification, setVerification] = useState<ProfileVerificationRead | null>(null);

  // Form fields
  const [sector, setSector] = useState('fintech');
  const [stages, setStages] = useState<string[]>([]);
  const [skillsText, setSkillsText] = useState('');
  const [availability, setAvailability] = useState<TalentAvailability>('open');
  const [isOpen, setIsOpen] = useState(true);
  const [location, setLocation] = useState('');
  const [summary, setSummary] = useState('');

  // Investor-specific ticket fields (PKR)
  const [ticketMinText, setTicketMinText] = useState('');
  const [ticketMaxText, setTicketMaxText] = useState('');

  // Consent
  const [consentAccepted, setConsentAccepted] = useState(false);

  // UI states
  const [loaded, setLoaded] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [verificationError, setVerificationError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [savedMessage, setSavedMessage] = useState('');
  const [saveError, setSaveError] = useState('');

  const isLoading = authLoading || (!loaded && !fetchError);

  // -------------------------------------------------------------------------
  // Load
  // -------------------------------------------------------------------------

  useEffect(() => {
    if (authLoading) return;

    let cancelled = false;
    const token = authStorage.getToken();

    async function loadData() {
      try {
        const [profileRes, verifRes] = await Promise.allSettled([
          api.get<EcosystemProfileRead>('/matching/me/profile', { token }),
          api.get<ProfileVerificationRead>('/verification/me', { token }),
        ]);
        if (cancelled) return;

        if (profileRes.status === 'fulfilled') {
          const ep = profileRes.value;
          setEcosystemProfile(ep);
          setSector(ep.sector || 'fintech');
          setStages(ep.stages ?? []);
          setSkillsText((ep.skills ?? []).join(', '));
          setAvailability(ep.availability ?? 'open');
          setIsOpen(ep.is_open ?? true);
          setLocation(ep.location ?? '');
          setSummary(ep.summary ?? '');
          setTicketMinText(formatPkrDisplay(ep.ticket_min));
          setTicketMaxText(formatPkrDisplay(ep.ticket_max));
          setConsentAccepted(true);
        } else {
          const err = profileRes.reason;
          if (err instanceof ApiError && err.status === 404) {
            // No profile yet — show empty form
          } else {
            setFetchError(
              err instanceof ApiError
                ? err.detail
                : err instanceof Error
                  ? err.message
                  : 'Failed to load profile.'
            );
          }
        }

        if (verifRes.status === 'fulfilled') {
          setVerification(verifRes.value);
          setVerificationError('');
        } else {
          const err = verifRes.reason;
          if (err instanceof ApiError && err.status === 404) {
            // Not submitted yet
            setVerification(null);
            setVerificationError('');
          } else {
            setVerificationError(
              err instanceof ApiError ? (err.status === 502 || err.status === 503 ? 'Verification is temporarily unavailable. You can still edit and save your profile.' : err.status === 429 ? 'Too many requests. Please wait a moment and try again.' : err.detail) : err instanceof Error ? err.message : 'Failed to load verification status.'
            );
          }
        }
      } finally {
        if (!cancelled) setLoaded(true);
      }
    }

    loadData().catch((err) => {
      if (!cancelled) {
        setFetchError(err instanceof Error ? err.message : 'Failed to load profile.');
        setLoaded(true);
      }
    });

    return () => { cancelled = true; };
  }, [authLoading]);  

  // -------------------------------------------------------------------------
  // Save
  // -------------------------------------------------------------------------

  const parseSkills = (text: string): string[] =>
    text.split(',').map((s) => s.trim()).filter((s) => s.length > 0);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError('');
    setSavedMessage('');

    if (!consentAccepted) {
      setSaveError('Please accept the data processing consent before saving.');
      return;
    }
    if (stages.length === 0) {
      setSaveError('Please select at least one preferred startup stage.');
      return;
    }
    if (!location.trim()) {
      setSaveError('Please enter your location.');
      return;
    }
    if (!summary.trim()) {
      setSaveError('Please enter a professional summary.');
      return;
    }

    const ticketMin = parsePkrInput(ticketMinText);
    const ticketMax = parsePkrInput(ticketMaxText);

    // Client-side validation: ticket_max must be >= ticket_min if both are set
    if (ticketMin !== null && ticketMax !== null && ticketMax < ticketMin) {
      setSaveError('Maximum ticket size must be at least the minimum ticket size (PKR).');
      return;
    }

    const computedIsOpen = availability === 'closed' ? false : isOpen;
    const token = authStorage.getToken();
    setSubmitting(true);

    try {
      const payload: EcosystemProfileWrite = {
        consent_accepted: consentAccepted,
        sector,
        stages,
        skills: parseSkills(skillsText),
        availability,
        ticket_min: ticketMin,
        ticket_max: ticketMax,
        location: location.trim(),
        summary: summary.trim(),
        is_open: computedIsOpen,
      };
      const saved = await api.put<EcosystemProfileRead>('/matching/me/profile', payload, { token });
      setEcosystemProfile(saved);
      setTicketMinText(formatPkrDisplay(saved.ticket_min));
      setTicketMaxText(formatPkrDisplay(saved.ticket_max));
      setSavedMessage('Profile saved successfully.');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429) {
          setSaveError('Too many requests. Please wait a moment and try again.');
        } else if (err.status === 502) {
          setSaveError('Service unavailable. Please try again later.');
        } else {
          setSaveError(err.detail || 'Failed to save profile. Please check your inputs.');
        }
      } else {
        setSaveError(err instanceof Error ? err.message : 'Failed to save profile.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const toggleStage = (value: string) =>
    setStages((prev) =>
      prev.includes(value) ? prev.filter((s) => s !== value) : [...prev, value]
    );

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  if (isLoading) {
    return (
      <div className="w-full flex items-center justify-center py-20">
        <Spinner size="large" />
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <DossierStrip
        label="Investor Workspace"
        context={location ? `${location} hub` : undefined}
        initials={
          ecosystemProfile?.location
            ? ecosystemProfile.location.slice(0, 2).toUpperCase()
            : 'IV'
        }
      />
      <PageHeader
        title="Investor profile"
        subtitle="Define your investment thesis, stage preferences, ticket sizes, and accreditation status."
        action={
          ecosystemProfile ? (
            <span className={styles.pendingBadge}>Profile active</span>
          ) : undefined
        }
      />

      {fetchError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-control bg-status-error-wash border border-status-error/20 px-4 py-3 text-sm text-status-error"
        >
          <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{fetchError}</span>
        </div>
      )}

      <div className={styles.twoColumnLayout}>
        {/* Main form */}
        <form onSubmit={handleSave} noValidate>
          <div className={styles.formCard}>
            {savedMessage && (
              <div
                role="status"
                className="rounded-control bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800"
              >
                {savedMessage}
              </div>
            )}
            {saveError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-control bg-status-error-wash border border-status-error/20 px-4 py-3 text-sm text-status-error"
              >
                <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>{saveError}</span>
              </div>
            )}

            {/* ---- Location ---- */}
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="location">
                Location <span className="text-status-error">*</span>
              </label>
              <Input
                id="location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Karachi, Lahore"
                disabled={submitting}
                required
              />
            </div>

            {/* ---- Primary sector ---- */}
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="sector">
                Primary sector <span className="text-status-error">*</span>
              </label>
              <Select
                id="sector"
                value={sector}
                onChange={(e) => setSector(e.target.value)}
                disabled={submitting}
                options={SECTOR_OPTIONS}
              />
            </div>

            {/* ---- Preferred startup stages ---- */}
            <div className={styles.fieldGroup}>
              <fieldset>
                <legend className={styles.fieldLabel}>
                  Preferred startup stages <span className="text-status-error">*</span>
                </legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {STAGE_OPTIONS.map((opt) => {
                    const checked = stages.includes(opt.value);
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        onClick={() => toggleStage(opt.value)}
                        disabled={submitting}
                        className={`min-h-[44px] px-4 py-2 rounded-pill text-sm font-medium border transition-colors focus:outline-none focus:ring-2 focus:ring-accent ${
                          checked
                            ? 'bg-ink text-white border-ink'
                            : 'bg-white text-ink border-hairline-subtle hover:border-ink'
                        } disabled:opacity-50`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <span className={styles.fieldHint}>Select 1 to 4 stages.</span>
              </fieldset>
            </div>

            {/* ---- Ticket sizes (PKR) ---- */}
            <div className={styles.fieldGroup}>
              <fieldset>
                <legend className={styles.fieldLabel}>Ticket size (PKR)</legend>
                <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel} htmlFor="ticket-min">
                      Minimum
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-text-muted select-none">
                        PKR
                      </span>
                      <Input
                        id="ticket-min"
                        value={ticketMinText}
                        onChange={(e) => setTicketMinText(e.target.value)}
                        placeholder="e.g. 5,000,000"
                        disabled={submitting}
                        className="pl-12"
                        inputMode="numeric"
                      />
                    </div>
                  </div>
                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel} htmlFor="ticket-max">
                      Maximum
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-text-muted select-none">
                        PKR
                      </span>
                      <Input
                        id="ticket-max"
                        value={ticketMaxText}
                        onChange={(e) => setTicketMaxText(e.target.value)}
                        placeholder="e.g. 50,000,000"
                        disabled={submitting}
                        className="pl-12"
                        inputMode="numeric"
                      />
                    </div>
                  </div>
                </div>
                <span className={styles.fieldHint}>
                  Optional. Enter amounts in Pakistani Rupees. Maximum must be at least the minimum.
                  Leave blank to omit.
                </span>
              </fieldset>
            </div>

            {/* ---- Skills / investment focus ---- */}
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="skills">
                Investment focus areas
              </label>
              <Input
                id="skills"
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                placeholder="e.g. B2B SaaS, mobile payments, climate tech"
                disabled={submitting}
              />
              <span className={styles.fieldHint}>Comma-separated list. Up to 50 items.</span>
            </div>

            {/* ---- Availability ---- */}
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="availability">
                Availability <span className="text-status-error">*</span>
              </label>
              <Select
                id="availability"
                value={availability}
                onChange={(e) => {
                  const val = e.target.value as TalentAvailability;
                  setAvailability(val);
                  if (val === 'closed') setIsOpen(false);
                }}
                disabled={submitting}
                options={AVAILABILITY_OPTIONS}
              />
            </div>

            {/* ---- Profile open toggle (only shown when not closed) ---- */}
            {availability !== 'closed' && (
              <div className={styles.fieldGroup}>
                <label className="flex items-center gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-hairline-subtle accent-ink"
                    checked={isOpen}
                    onChange={(e) => setIsOpen(e.target.checked)}
                    disabled={submitting}
                  />
                  <span className={styles.fieldLabel}>
                    Show my profile to founders looking for investment
                  </span>
                </label>
                <span className={styles.fieldHint}>
                  When unchecked, your profile is hidden from discovery.
                </span>
              </div>
            )}

            {/* ---- Investment thesis / summary ---- */}
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="summary">
                Investment thesis <span className="text-status-error">*</span>
              </label>
              <Textarea
                id="summary"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Describe your investment focus, the kinds of founders and businesses you back, and what you look for in a deal."
                rows={5}
                maxLength={3000}
                disabled={submitting}
                required
              />
              <span className={styles.fieldHint}>
                Up to 3000 characters. This is shown to founders when requesting introductions.
              </span>
            </div>

            {/* ---- Consent ---- */}
            <ConsentBox
              id="investor-profile-consent"
              checked={consentAccepted}
              onChange={setConsentAccepted}
              label="I consent to this profile data being used for ecosystem matching."
              details="Your profile is used to match you with startups and displayed to verified platform members. You can delete your data at any time from your account settings."
              disabled={submitting}
            />

            {/* ---- Actions ---- */}
            <div className="flex items-center gap-4 pt-2">
              <Button type="submit" variant="primary" disabled={submitting || !consentAccepted}>
                {submitting ? <Spinner size="sm" /> : 'Save profile'}
              </Button>
            </div>
          </div>
        </form>

        {/* Sidebar hints */}
        <aside className={styles.sidebar}>
          <div className={styles.sidebarCard}>
            <h3 className={styles.sidebarHeading}>About your investor profile</h3>
            <p className={styles.sidebarText}>
              Your profile is shown to founders seeking investment in your sector and stage focus. It
              is not a funding commitment. Founders initiate introductions; you decide whether to respond.
            </p>
            <p className={styles.sidebarText + ' mt-3'}>
              Contact details are never shared until both sides accept an introduction request.
            </p>
          </div>

          {/* Accreditation / SECP verification card */}
          <ProfileVerificationCard
            title="Accreditation status"
            verification={verification}
            verificationError={verificationError}
            onVerificationChange={(v) => setVerification(v)}
          />

          {/* Portfolio track record — no backend field on this page yet */}
          <div className={styles.sidebarCard}>
            <h3 className={styles.sidebarHeading}>Portfolio track record</h3>
            <p className={styles.sidebarText}>
              <span className="text-text-muted italic">Not saved to your profile yet.</span>
            </p>
            <p className={styles.sidebarText + ' mt-2'}>
              Previous investments and exit history are not stored on the platform. They can be
              referenced in your investment thesis above.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
