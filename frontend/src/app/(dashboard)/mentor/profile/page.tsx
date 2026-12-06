'use client';

/**
 * Mentor Profile (/mentor/profile)
 * Wires GET/PUT /api/v1/matching/me/profile.
 * Pattern: auth gating with const { isLoading: authLoading } = useAuth(),
 * pass the token, derive loading during render, no setState in effect bodies.
 * FR-23 (mentor slice).
 */

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { PageHeader } from '@/components/layout/PageHeader';
import { Input, Textarea, Select, Button, Spinner, ConsentBox, ProfileVerificationCard, FormMessage, VerificationStatusBadge } from '@/components/ui';
import { ProfileHeroCard } from '@/components/ui/ProfileHeroCard';
import { ProfileSidebarGuides } from '@/components/ui/ProfileSidebarGuides';
import { computeProfileCompletion } from '@/lib/profileCompletion';
import { api, ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import { clearRegistrationProfileDraft, readRegistrationProfileDraft } from '@/lib/registrationProfileDraft';
import { PROFILE_SECTOR_OPTIONS } from '@/lib/sectors';
import type {
  EcosystemProfileRead,
  EcosystemProfileWrite,
  TalentAvailability,
} from '@/types/talent';
import type { ProfileVerificationRead } from '@/types/verification';
import styles from './MentorProfile.module.css';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

// Allowed stages values: exactly these strings from the backend Literal["idea","mvp","growth","scaling"]
const STAGE_OPTIONS = [
  { value: 'idea', label: 'Idea' },
  { value: 'mvp', label: 'MVP / Prototype' },
  { value: 'growth', label: 'Early growth' },
  { value: 'scaling', label: 'Scaling' },
];

const AVAILABILITY_OPTIONS = [
  { value: 'open', label: 'Open to opportunities' },
  { value: 'limited', label: 'Limited availability' },
  { value: 'closed', label: 'Closed / Not mentoring' },
];

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------

export default function MentorProfilePage() {
  const { user, isLoading: authLoading } = useAuth();
  const { showToast } = useToast();

  // Loaded data
  const [ecosystemProfile, setEcosystemProfile] = useState<EcosystemProfileRead | null>(null);
  const [verification, setVerification] = useState<ProfileVerificationRead | null>(null);

  // Form fields
  const [sector, setSector] = useState('');
  const [stages, setStages] = useState<string[]>([]);
  const [skillsText, setSkillsText] = useState('');
  const [availability, setAvailability] = useState<TalentAvailability>('open');
  const [isOpen, setIsOpen] = useState(true);
  const [location, setLocation] = useState('');
  const [summary, setSummary] = useState('');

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
          setSector(ep.sector || '');
          setStages(ep.stages ?? []);
          setSkillsText((ep.skills ?? []).join(', '));
          setAvailability(ep.availability ?? 'open');
          setIsOpen(ep.is_open ?? true);
          setLocation(ep.location ?? '');
          setSummary(ep.summary ?? '');
          setConsentAccepted(true);
        } else {
          const err = profileRes.reason;
          if (err instanceof ApiError && err.status === 404) {
            const draft = user ? readRegistrationProfileDraft(user.id, user.role) : null;
            if (draft) {
              setSector(draft.sector);
              setStages(draft.stages);
              setSkillsText(draft.skills.join(', '));
            }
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
            // Not submitted yet — clean state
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
  }, [authLoading, user]);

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
    if (!sector) {
      setSaveError('Please select a sector.');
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
        location: location.trim(),
        summary: summary.trim(),
        is_open: computedIsOpen,
      };
      const saved = await api.put<EcosystemProfileRead>('/matching/me/profile', payload, { token });
      setEcosystemProfile(saved);
      if (user) clearRegistrationProfileDraft(user.id, user.role);
      showToast('Profile saved successfully.', 'success');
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
      <PageHeader
        title="Mentor profile"
        subtitle="Manage your advisory expertise, sector preferences, and availability for startup founders."
        caption="Contact details stay hidden until both sides accept."
        action={
          <VerificationStatusBadge
            fallbackLabel={ecosystemProfile ? 'Profile active' : undefined}
          />
        }
      />

      {fetchError && (
        <FormMessage variant="error">
          {fetchError}
        </FormMessage>
      )}

      <ProfileHeroCard
        roleLabel="Mentor"
        fullName={user?.fullName || 'Mentor'}
        hasPhoto={user?.hasPhoto}
        initials={(user?.fullName || user?.email || 'MN')
          .split(' ')
          .filter(Boolean)
          .map((n) => n[0])
          .join('')
          .slice(0, 2)
          .toUpperCase()}
        description={summary.trim() || undefined}
        location={location.trim() || undefined}
        tags={[
          sector ? sector : '',
          availability ? `Availability: ${availability}` : '',
        ].filter(Boolean)}
        statusLabel={
          verification?.status === 'verified' || verification?.status === 'auto_verified'
            ? 'Approved'
            : verification?.status === 'rejected' || verification?.status === 'auto_rejected'
              ? 'Rejected'
              : verification
                ? 'Under review'
                : 'Not submitted'
        }
        statusVariant={
          verification?.status === 'verified' || verification?.status === 'auto_verified'
            ? 'approved'
            : verification?.status === 'rejected' || verification?.status === 'auto_rejected'
              ? 'rejected'
              : verification
                ? 'pending'
                : 'neutral'
        }
      />

      <div className={styles.twoColumnLayout}>
        {/* Main form */}
        <form onSubmit={handleSave} noValidate>
          <div className={styles.formCard}>
            {savedMessage && (
              <FormMessage variant="success">
                {savedMessage}
              </FormMessage>
            )}
            {saveError && (
              <FormMessage variant="error">
                {saveError}
              </FormMessage>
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
                options={PROFILE_SECTOR_OPTIONS}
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

            {/* ---- Skills / expertise ---- */}
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="skills">
                Advisory skills and expertise
              </label>
              <Input
                id="skills"
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                placeholder="e.g. Product strategy, B2B SaaS, Go-to-market"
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
                    Show my profile to startup founders looking for mentors
                  </span>
                </label>
                <span className={styles.fieldHint}>
                  When unchecked, your profile is hidden from discovery.
                </span>
              </div>
            )}

            {/* ---- Professional summary ---- */}
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="summary">
                Professional summary <span className="text-status-error">*</span>
              </label>
              <Textarea
                id="summary"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Describe your advisory focus, background, and what kinds of startup founders you work best with."
                rows={5}
                maxLength={3000}
                disabled={submitting}
                required
              />
              <span className={styles.fieldHint}>
                Up to 3000 characters. This is shown to startup founders when requesting introductions.
              </span>
            </div>

            {/* ---- Consent ---- */}
            <ConsentBox
              id="mentor-profile-consent"
              checked={consentAccepted}
              onChange={setConsentAccepted}
              label="I consent to this profile data being used for ecosystem matching."
              details="Your profile is used to match you with startup founders and displayed to verified platform members. You can delete your data at any time from your account settings."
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
            <h3 className={styles.sidebarHeading}>About your mentor profile</h3>
            <p className={styles.sidebarText}>
              Your profile is shown to startup founders who are looking for mentorship in your sector. It is
              not a funding commitment. Startup founders initiate introductions; you decide whether to respond.
            </p>
            <p className={styles.sidebarText + ' mt-3'}>
              Contact details are never shared until both sides accept an introduction request.
            </p>
          </div>

          {/* SECP verification card */}
          <ProfileVerificationCard
            title="SECP verification status"
            verification={verification}
            verificationError={verificationError}
            onVerificationChange={(v) => setVerification(v)}
          />

          <ProfileSidebarGuides
            role="mentor"
            completion={computeProfileCompletion({ role: 'mentor', ecosystemProfile })}
          />
        </aside>
      </div>
    </div>
  );
}
