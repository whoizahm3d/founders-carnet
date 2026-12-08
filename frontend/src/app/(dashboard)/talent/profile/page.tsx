'use client';

/**
 * Talent Profile (/talent/profile)
 * Wires /api/v1/talent/me/profile (GET/PUT) and /api/v1/matching/me/profile (GET/PUT).
 * Pattern: wait for auth loading, pass token, derive loading during render,
 * no setState inside effect bodies, formatValidationMessage for 422s.
 * FR-6, FR-23 (talent slice).
 */

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { PageHeader } from '@/components/layout/PageHeader';
import { Input, Textarea, Select, Button, Spinner, ConsentBox, FormMessage } from '@/components/ui';
import { ProfileHeroCard } from '@/components/ui/ProfileHeroCard';
import { ProfileSidebarGuides } from '@/components/ui/ProfileSidebarGuides';
import { computeProfileCompletion } from '@/lib/profileCompletion';
import { api, ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import { clearRegistrationProfileDraft, readRegistrationProfileDraft } from '@/lib/registrationProfileDraft';
import { PROFILE_SECTOR_OPTIONS } from '@/lib/sectors';
import { fetchTalentResumeHistory, mergeSkillsText } from '@/lib/resumePrefill';
import {
  ResumePrefillDialog,
  type PrefillSelectionPayload,
} from './ResumePrefillDialog';
import type {
  TalentProfileRead,
  TalentProfileWrite,
  EcosystemProfileRead,
  EcosystemProfileWrite,
  TalentAvailability,
  TalentEmploymentType,
  WorkMode,
  ExperienceEntry,
  EducationEntry,
  ResumeOptimizationRead,
} from '@/types/talent';
import styles from './TalentProfile.module.css';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const STAGE_OPTIONS = [
  { value: 'idea', label: 'Idea' },
  { value: 'mvp', label: 'MVP / Prototype' },
  { value: 'growth', label: 'Early growth' },
  { value: 'scaling', label: 'Scaling' },
];

const AVAILABILITY_OPTIONS = [
  { value: 'open', label: 'Open to opportunities' },
  { value: 'limited', label: 'Limited availability' },
  { value: 'closed', label: 'Closed / Not available' },
];

const WORK_MODE_OPTIONS = [
  { value: '', label: 'Not set' },
  { value: 'onsite', label: 'Onsite' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'remote', label: 'Remote' },
];

const EMPLOYMENT_TYPE_OPTIONS = [
  { value: '', label: 'Not set' },
  { value: 'full_time', label: 'Full time' },
  { value: 'part_time', label: 'Part time' },
  { value: 'internship', label: 'Internship' },
];

const CURRENT_YEAR = new Date().getFullYear();

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function emptyExp(): ExperienceEntry {
  return { company: '', role: '', start_year: CURRENT_YEAR, end_year: null, description: null };
}

function emptyEdu(): EducationEntry {
  return { institution: '', degree: '', field_of_study: null, start_year: CURRENT_YEAR, end_year: null };
}

function yearOptions(): number[] {
  const years: number[] = [];
  for (let y = CURRENT_YEAR + 2; y >= 1950; y--) years.push(y);
  return years;
}

const YEARS = yearOptions();

// Derived SelectOption arrays built once from YEARS
const YEAR_OPTIONS: { value: string; label: string }[] = YEARS.map((y) => ({
  value: String(y),
  label: String(y),
}));

// End-year selects include a leading "Present" option (value = "")
const YEAR_OPTIONS_PRESENT: { value: string; label: string }[] = [
  { value: '', label: 'Present' },
  ...YEAR_OPTIONS,
];

// Education end-year uses slightly different wording
const YEAR_OPTIONS_ONGOING: { value: string; label: string }[] = [
  { value: '', label: 'Present / ongoing' },
  ...YEAR_OPTIONS,
];

// ---------------------------------------------------------------------------
// Row editors
// ---------------------------------------------------------------------------

interface ExpRowProps {
  entry: ExperienceEntry;
  index: number;
  disabled: boolean;
  onChange: (i: number, patch: Partial<ExperienceEntry>) => void;
  onRemove: (i: number) => void;
}

function ExperienceRow({ entry, index, disabled, onChange, onRemove }: ExpRowProps) {
  return (
    <div
      data-testid={`exp-row-${index}`}
      className="rounded-control border border-hairline-subtle bg-fill p-4 flex flex-col gap-3"
    >
      <div className="flex justify-between items-center">
        <span className={`${styles.fieldLabel} text-xs uppercase tracking-wide`}>
          Experience {index + 1}
        </span>
        <button
          type="button"
          aria-label={`Remove experience ${index + 1}`}
          onClick={() => onRemove(index)}
          disabled={disabled}
          className="text-status-error text-sm font-medium disabled:opacity-40 hover:underline min-h-[44px] px-2"
        >
          Remove
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel} htmlFor={`exp-company-${index}`}>
            Company <span className="text-status-error">*</span>
          </label>
          <Input
            id={`exp-company-${index}`}
            value={entry.company}
            onChange={(e) => onChange(index, { company: e.target.value })}
            placeholder="e.g. Acme Corp"
            disabled={disabled}
            maxLength={120}
          />
        </div>
        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel} htmlFor={`exp-role-${index}`}>
            Role <span className="text-status-error">*</span>
          </label>
          <Input
            id={`exp-role-${index}`}
            value={entry.role}
            onChange={(e) => onChange(index, { role: e.target.value })}
            placeholder="e.g. Lead Engineer"
            disabled={disabled}
            maxLength={120}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel} htmlFor={`exp-start-${index}`}>
            Start year <span className="text-status-error">*</span>
          </label>
          <Select
            id={`exp-start-${index}`}
            value={String(entry.start_year)}
            onChange={(e) => onChange(index, { start_year: parseInt(e.target.value, 10) })}
            disabled={disabled}
            options={YEAR_OPTIONS}
          />
        </div>
        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel} htmlFor={`exp-end-${index}`}>
            End year
          </label>
          <Select
            id={`exp-end-${index}`}
            value={entry.end_year == null ? '' : String(entry.end_year)}
            onChange={(e) =>
              onChange(index, { end_year: e.target.value === '' ? null : parseInt(e.target.value, 10) })
            }
            disabled={disabled}
            options={YEAR_OPTIONS_PRESENT}
          />
        </div>
      </div>

      <div className={styles.fieldGroup}>
        <label className={styles.fieldLabel} htmlFor={`exp-desc-${index}`}>
          Description
        </label>
        <Textarea
          id={`exp-desc-${index}`}
          value={entry.description ?? ''}
          onChange={(e) => onChange(index, { description: e.target.value || null })}
          placeholder="Brief description of your responsibilities and impact."
          rows={2}
          maxLength={1000}
          disabled={disabled}
        />
      </div>
    </div>
  );
}

interface EduRowProps {
  entry: EducationEntry;
  index: number;
  disabled: boolean;
  onChange: (i: number, patch: Partial<EducationEntry>) => void;
  onRemove: (i: number) => void;
}

function EducationRow({ entry, index, disabled, onChange, onRemove }: EduRowProps) {
  return (
    <div
      data-testid={`edu-row-${index}`}
      className="rounded-control border border-hairline-subtle bg-fill p-4 flex flex-col gap-3"
    >
      <div className="flex justify-between items-center">
        <span className={`${styles.fieldLabel} text-xs uppercase tracking-wide`}>
          Education {index + 1}
        </span>
        <button
          type="button"
          aria-label={`Remove education ${index + 1}`}
          onClick={() => onRemove(index)}
          disabled={disabled}
          className="text-status-error text-sm font-medium disabled:opacity-40 hover:underline min-h-[44px] px-2"
        >
          Remove
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel} htmlFor={`edu-inst-${index}`}>
            Institution <span className="text-status-error">*</span>
          </label>
          <Input
            id={`edu-inst-${index}`}
            value={entry.institution}
            onChange={(e) => onChange(index, { institution: e.target.value })}
            placeholder="e.g. LUMS"
            disabled={disabled}
            maxLength={120}
          />
        </div>
        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel} htmlFor={`edu-degree-${index}`}>
            Degree <span className="text-status-error">*</span>
          </label>
          <Input
            id={`edu-degree-${index}`}
            value={entry.degree}
            onChange={(e) => onChange(index, { degree: e.target.value })}
            placeholder="e.g. BSc Computer Science"
            disabled={disabled}
            maxLength={120}
          />
        </div>
      </div>

      <div className={styles.fieldGroup}>
        <label className={styles.fieldLabel} htmlFor={`edu-field-${index}`}>
          Field of study
        </label>
        <Input
          id={`edu-field-${index}`}
          value={entry.field_of_study ?? ''}
          onChange={(e) => onChange(index, { field_of_study: e.target.value || null })}
          placeholder="e.g. Software Engineering"
          disabled={disabled}
          maxLength={120}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel} htmlFor={`edu-start-${index}`}>
            Start year <span className="text-status-error">*</span>
          </label>
          <Select
            id={`edu-start-${index}`}
            value={String(entry.start_year)}
            onChange={(e) => onChange(index, { start_year: parseInt(e.target.value, 10) })}
            disabled={disabled}
            options={YEAR_OPTIONS}
          />
        </div>
        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel} htmlFor={`edu-end-${index}`}>
            End year
          </label>
          <Select
            id={`edu-end-${index}`}
            value={entry.end_year == null ? '' : String(entry.end_year)}
            onChange={(e) =>
              onChange(index, { end_year: e.target.value === '' ? null : parseInt(e.target.value, 10) })
            }
            disabled={disabled}
            options={YEAR_OPTIONS_ONGOING}
          />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------

export default function TalentProfilePage() {
  const { user, isLoading: authLoading } = useAuth();
  const { showToast } = useToast();

  // Loaded data
  const [talentProfile, setTalentProfile] = useState<TalentProfileRead | null>(null);
  const [ecosystemProfile, setEcosystemProfile] = useState<EcosystemProfileRead | null>(null);

  // Form fields — matching profile
  const [sector, setSector] = useState('');
  const [stages, setStages] = useState<string[]>([]);
  const [skillsText, setSkillsText] = useState('');
  const [availability, setAvailability] = useState<TalentAvailability>('open');
  const [isOpen, setIsOpen] = useState(true);
  const [location, setLocation] = useState('');
  const [summary, setSummary] = useState('');

  // Form fields — talent profile (basic)
  const [githubUrl, setGithubUrl] = useState('');
  const [headline, setHeadline] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [expectedSalaryMin, setExpectedSalaryMin] = useState('');
  const [expectedSalaryMax, setExpectedSalaryMax] = useState('');
  const [salaryError, setSalaryError] = useState('');
  const [preferredWorkMode, setPreferredWorkMode] = useState<WorkMode | ''>('');
  const [employmentType, setEmploymentType] = useState<TalentEmploymentType | ''>('');

  // Form fields — talent profile (lists)
  const [experience, setExperience] = useState<ExperienceEntry[]>([]);
  const [education, setEducation] = useState<EducationEntry[]>([]);

  // Consent
  const [consentAccepted, setConsentAccepted] = useState(false);

  // UI states
  const [loaded, setLoaded] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [savedMessage, setSavedMessage] = useState('');
  const [saveError, setSaveError] = useState('');
  const [resumeAnalyses, setResumeAnalyses] = useState<ResumeOptimizationRead[]>([]);
  const [prefillOpen, setPrefillOpen] = useState(false);

  const isLoading = authLoading || (!loaded && !fetchError);

  // -------------------------------------------------------------------------
  // Load
  // -------------------------------------------------------------------------

  useEffect(() => {
    if (authLoading) return;

    let cancelled = false;
    const token = authStorage.getToken();

    async function loadData() {
      const [talentResult, ecosystemResult, historyResult] = await Promise.allSettled([
        api.get<TalentProfileRead>('/talent/me/profile', { token }),
        api.get<EcosystemProfileRead>('/matching/me/profile', { token }),
        fetchTalentResumeHistory(token, 20),
      ]);

      if (cancelled) return;

      if (talentResult.status === 'fulfilled') {
        const tp = talentResult.value;
        setTalentProfile(tp);
        setGithubUrl(tp.github_url ?? '');
        setHeadline(tp.headline ?? '');
        setLinkedinUrl(tp.linkedin_url ?? '');
        setPortfolioUrl(tp.portfolio_url ?? '');
        setExpectedSalaryMin(
          tp.expected_salary_min != null ? String(tp.expected_salary_min) : ''
        );
        setExpectedSalaryMax(
          tp.expected_salary_max != null ? String(tp.expected_salary_max) : ''
        );
        setPreferredWorkMode(tp.preferred_work_mode ?? '');
        setEmploymentType(tp.employment_type ?? '');
        setExperience(tp.experience ?? []);
        setEducation(tp.education ?? []);
        setConsentAccepted(true);
      } else if (
        !(talentResult.reason instanceof ApiError && talentResult.reason.status === 404)
      ) {
        setFetchError(
          talentResult.reason instanceof ApiError
            ? talentResult.reason.detail
            : talentResult.reason instanceof Error
              ? talentResult.reason.message
              : 'Failed to load talent profile.'
        );
      }

      if (ecosystemResult.status === 'fulfilled') {
        const ep = ecosystemResult.value;
        setEcosystemProfile(ep);
        setSector(ep.sector || '');
        setStages(ep.stages ?? []);
        setSkillsText((ep.skills ?? []).join(', '));
        setAvailability(ep.availability ?? 'open');
        setIsOpen(ep.is_open ?? true);
        setLocation(ep.location ?? '');
        setSummary(ep.summary ?? '');
        setConsentAccepted(true);
      } else if (
        !(ecosystemResult.reason instanceof ApiError && ecosystemResult.reason.status === 404)
      ) {
        const ecoErrorMsg =
          ecosystemResult.reason instanceof ApiError
            ? ecosystemResult.reason.detail
            : ecosystemResult.reason instanceof Error
              ? ecosystemResult.reason.message
              : 'Failed to load matching profile.';
        setFetchError((prev) => prev || ecoErrorMsg);
      } else {
        const draft = user ? readRegistrationProfileDraft(user.id, user.role) : null;
        if (draft) {
          setSector(draft.sector);
          setStages(draft.stages);
          setSkillsText(draft.skills.join(', '));
        }
      }

      if (historyResult.status === 'fulfilled') {
        setResumeAnalyses(historyResult.value);
      } else {
        setResumeAnalyses([]);
      }

      setLoaded(true);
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
  // List editors
  // -------------------------------------------------------------------------

  const patchExp = (i: number, patch: Partial<ExperienceEntry>) =>
    setExperience((prev) => prev.map((e, idx) => idx === i ? { ...e, ...patch } : e));

  const removeExp = (i: number) =>
    setExperience((prev) => prev.filter((_, idx) => idx !== i));

  const patchEdu = (i: number, patch: Partial<EducationEntry>) =>
    setEducation((prev) => prev.map((e, idx) => idx === i ? { ...e, ...patch } : e));

  const removeEdu = (i: number) =>
    setEducation((prev) => prev.filter((_, idx) => idx !== i));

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

    const minTrimmed = expectedSalaryMin.trim();
    const maxTrimmed = expectedSalaryMax.trim();
    const parsedSalaryMin = minTrimmed === '' ? null : Number(minTrimmed);
    const parsedSalaryMax = maxTrimmed === '' ? null : Number(maxTrimmed);
    if (parsedSalaryMin !== null && (!Number.isFinite(parsedSalaryMin) || parsedSalaryMin < 0)) {
      const msg = 'Expected salary must be a non-negative number.';
      setSalaryError(msg);
      setSaveError(msg);
      return;
    }
    if (parsedSalaryMax !== null && (!Number.isFinite(parsedSalaryMax) || parsedSalaryMax < 0)) {
      const msg = 'Expected salary must be a non-negative number.';
      setSalaryError(msg);
      setSaveError(msg);
      return;
    }
    if (parsedSalaryMin !== null && parsedSalaryMax !== null && parsedSalaryMin > parsedSalaryMax) {
      const msg = 'Expected salary maximum must be at least minimum.';
      setSalaryError(msg);
      setSaveError(msg);
      return;
    }
    setSalaryError('');

    const token = authStorage.getToken();
    setSubmitting(true);

    try {
      // 1. PUT /matching/me/profile first
      const ecosystemPayload: EcosystemProfileWrite = {
        consent_accepted: consentAccepted,
        sector,
        stages,
        skills: parseSkills(skillsText),
        availability,
        ticket_min: null,
        ticket_max: null,
        location: location.trim(),
        summary: summary.trim(),
        is_open: availability === 'closed' ? false : isOpen,
      };
      const savedEco = await api.put<EcosystemProfileRead>('/matching/me/profile', ecosystemPayload, { token });
      setEcosystemProfile(savedEco);

      // 2. PUT /talent/me/profile second
      const talentPayload: TalentProfileWrite = {
        consent_accepted: consentAccepted,
        github_url: githubUrl.trim() || null,
        headline: headline.trim() || null,
        linkedin_url: linkedinUrl.trim() || null,
        portfolio_url: portfolioUrl.trim() || null,
        experience,
        education,
        expected_salary_min: parsedSalaryMin,
        expected_salary_max: parsedSalaryMax,
        preferred_work_mode: preferredWorkMode || null,
        employment_type: employmentType || null,
      };
      const savedTalent = await api.put<TalentProfileRead>('/talent/me/profile', talentPayload, { token });
      setTalentProfile(savedTalent);

      if (user) clearRegistrationProfileDraft(user.id, user.role);
      showToast('Profile saved successfully.', 'success');
    } catch (err) {
      if (err instanceof ApiError) {
        const apiSalaryError =
          err.fieldErrors?.expected_salary_max || err.fieldErrors?.expected_salary_min;
        if (apiSalaryError) {
          setSalaryError(apiSalaryError);
        }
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

  function handleApplyPrefill(selection: PrefillSelectionPayload) {
    if (selection.headline !== undefined) {
      setHeadline(selection.headline);
    }
    if (selection.skills !== undefined) {
      setSkillsText((prev) => mergeSkillsText(prev, selection.skills ?? []));
    }
    if (selection.experience.length > 0) {
      setExperience((prev) => [...prev, ...selection.experience].slice(0, 10));
    }
    if (selection.education.length > 0) {
      setEducation((prev) => [...prev, ...selection.education].slice(0, 5));
    }
    setSavedMessage('');
  }

  return (
    <div className={styles.container}>
      <PageHeader
        title="Job seeker profile"
        subtitle="Manage your skills, availability, and startup preferences for ecosystem introductions."
        caption="Contact details stay hidden until both sides accept."
      />

      {resumeAnalyses.length > 0 && (
        <div className="flex justify-end">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => setPrefillOpen(true)}
            className="min-h-[44px]"
          >
            Import from resume
          </Button>
        </div>
      )}

      <ResumePrefillDialog
        open={prefillOpen}
        onOpenChange={setPrefillOpen}
        analyses={resumeAnalyses}
        token={authStorage.getToken()}
        currentHeadline={headline}
        currentSkillsText={skillsText}
        currentExperience={experience}
        currentEducation={education}
        onApply={handleApplyPrefill}
      />

      {fetchError && (
        <FormMessage variant="error">
          {fetchError}
        </FormMessage>
      )}

      <ProfileHeroCard
        roleLabel="Job seeker"
        fullName={user?.fullName || 'Job seeker'}
        hasPhoto={user?.hasPhoto}
        initials={(user?.fullName || user?.email || 'JS')
          .split(' ')
          .filter(Boolean)
          .map((n) => n[0])
          .join('')
          .slice(0, 2)
          .toUpperCase()}
        subtitle={headline.trim() || undefined}
        description={summary.trim() || undefined}
        location={location.trim() || undefined}
        tags={[
          sector ? sector : '',
          preferredWorkMode || '',
          employmentType ? employmentType.replace('_', ' ') : '',
        ].filter(Boolean)}
        statusLabel={talentProfile ? 'Profile active' : 'Not saved'}
        statusVariant={talentProfile ? 'approved' : 'neutral'}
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

            {/* ---- Headline ---- */}
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="headline">
                Professional headline
              </label>
              <Input
                id="headline"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="e.g. Senior Backend Engineer — Distributed Systems"
                disabled={submitting}
                maxLength={150}
              />
              <span className={styles.fieldHint}>Up to 150 characters.</span>
            </div>

            {/* ---- GitHub URL ---- */}
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="github-url">
                GitHub profile URL
              </label>
              <Input
                id="github-url"
                type="url"
                value={githubUrl}
                onChange={(e) => setGithubUrl(e.target.value)}
                placeholder="https://github.com/username"
                disabled={submitting}
                autoComplete="url"
              />
              <span className={styles.fieldHint}>
                Must be a public HTTPS github.com URL. Leave blank to omit.
              </span>
            </div>

            {/* ---- LinkedIn URL ---- */}
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="linkedin-url">
                LinkedIn profile URL
              </label>
              <Input
                id="linkedin-url"
                type="url"
                value={linkedinUrl}
                onChange={(e) => setLinkedinUrl(e.target.value)}
                placeholder="https://linkedin.com/in/username"
                disabled={submitting}
                autoComplete="url"
              />
              <span className={styles.fieldHint}>
                Must be a public HTTPS linkedin.com URL. Leave blank to omit.
              </span>
            </div>

            {/* ---- Portfolio URL ---- */}
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="portfolio-url">
                Portfolio / personal site URL
              </label>
              <Input
                id="portfolio-url"
                type="url"
                value={portfolioUrl}
                onChange={(e) => setPortfolioUrl(e.target.value)}
                placeholder="https://yourportfolio.com"
                disabled={submitting}
                autoComplete="url"
              />
              <span className={styles.fieldHint}>Must use HTTPS. Leave blank to omit.</span>
            </div>

            {/* ---- Location ---- */}
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="location">
                Location <span className="text-status-error">*</span>
              </label>
              <Input
                id="location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Lahore, Karachi"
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
                        className={[
                          'px-3 py-1.5 rounded-control border text-sm transition-colors min-h-[44px]',
                          checked
                            ? 'bg-ink text-canvas border-ink'
                            : 'bg-fill border-hairline-subtle text-secondary hover:border-ink/40',
                          submitting ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer',
                        ].join(' ')}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <span className={`${styles.fieldHint} mt-1 block`}>Select 1 to 4 stages.</span>
              </fieldset>
            </div>

            {/* ---- Skills ---- */}
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="skills">
                Skills
              </label>
              <Input
                id="skills"
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                placeholder="e.g. Python, React, Go, PostgreSQL"
                disabled={submitting}
              />
              <span className={styles.fieldHint}>Comma-separated. Up to 50 items.</span>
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

            {/* ---- Open for introductions ---- */}
            <div className={styles.fieldGroup}>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={isOpen}
                  id="is-open"
                  onClick={() => {
                    if (availability !== 'closed') setIsOpen((v) => !v);
                  }}
                  disabled={submitting || availability === 'closed'}
                  className={[
                    'w-5 h-5 rounded-[6px] shrink-0 flex items-center justify-center transition-all border',
                    isOpen
                      ? 'bg-ink border-ink text-canvas'
                      : 'bg-fill border-hairline-subtle',
                    submitting || availability === 'closed'
                      ? 'opacity-60 cursor-not-allowed'
                      : 'cursor-pointer',
                  ].join(' ')}
                  aria-label="Open for introductions"
                >
                  {isOpen && (
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 12 12" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M2 6l3 3 5-5" />
                    </svg>
                  )}
                </button>
                <label
                  htmlFor="is-open"
                  className={`text-sm font-medium ${availability === 'closed' ? 'opacity-60' : ''}`}
                >
                  Open for introductions
                </label>
              </div>
              {availability === 'closed' && (
                <span className={styles.fieldHint}>
                  Automatically disabled when availability is closed.
                </span>
              )}
            </div>

            {/* ---- Professional summary ---- */}
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="summary">
                Professional summary <span className="text-status-error">*</span>
              </label>
              <Textarea
                id="summary"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Briefly describe your background, what you are looking for, and what you bring to a startup."
                rows={5}
                maxLength={3000}
                disabled={submitting}
                required
              />
              <span className={styles.fieldHint}>1 to 3000 characters.</span>
            </div>

            {/* ---- Compensation and work preferences ---- */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel} htmlFor="expected-salary-min">
                  Expected salary, minimum (PKR per month)
                </label>
                <Input
                  id="expected-salary-min"
                  type="number"
                  min={0}
                  step="any"
                  value={expectedSalaryMin}
                  onChange={(e) => {
                    setExpectedSalaryMin(e.target.value);
                    if (salaryError) setSalaryError('');
                  }}
                  error={salaryError || undefined}
                  placeholder="e.g. 200000"
                  disabled={submitting}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel} htmlFor="expected-salary-max">
                  Expected salary, maximum (PKR per month)
                </label>
                <Input
                  id="expected-salary-max"
                  type="number"
                  min={0}
                  step="any"
                  value={expectedSalaryMax}
                  onChange={(e) => {
                    setExpectedSalaryMax(e.target.value);
                    if (salaryError) setSalaryError('');
                  }}
                  error={salaryError || undefined}
                  placeholder="e.g. 400000"
                  disabled={submitting}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel} htmlFor="preferred-work-mode">
                  Preferred work mode
                </label>
                <Select
                  id="preferred-work-mode"
                  value={preferredWorkMode}
                  onChange={(e) => setPreferredWorkMode(e.target.value as WorkMode | '')}
                  options={WORK_MODE_OPTIONS}
                  disabled={submitting}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel} htmlFor="employment-type">
                  Employment type
                </label>
                <Select
                  id="employment-type"
                  value={employmentType}
                  onChange={(e) => setEmploymentType(e.target.value as TalentEmploymentType | '')}
                  options={EMPLOYMENT_TYPE_OPTIONS}
                  disabled={submitting}
                />
              </div>
            </div>

            {/* ---- Experience ---- */}
            <div className={styles.fieldGroup}>
              <div className="flex items-center justify-between mb-2">
                <span className={styles.fieldLabel}>Work experience</span>
                <span className={styles.fieldHint}>{experience.length} / 10</span>
              </div>
              <div className="flex flex-col gap-3">
                {experience.map((entry, i) => (
                  <ExperienceRow
                    key={i}
                    entry={entry}
                    index={i}
                    disabled={submitting}
                    onChange={patchExp}
                    onRemove={removeExp}
                  />
                ))}
              </div>
              {experience.length < 10 && (
                <button
                  type="button"
                  onClick={() => setExperience((prev) => [...prev, emptyExp()])}
                  disabled={submitting}
                  aria-label="Add experience"
                  className="mt-3 w-full min-h-[44px] rounded-control border border-dashed border-hairline-subtle text-sm text-secondary hover:border-ink/40 hover:text-ink transition-colors disabled:opacity-60"
                >
                  + Add experience
                </button>
              )}
            </div>

            {/* ---- Education ---- */}
            <div className={styles.fieldGroup}>
              <div className="flex items-center justify-between mb-2">
                <span className={styles.fieldLabel}>Education</span>
                <span className={styles.fieldHint}>{education.length} / 5</span>
              </div>
              <div className="flex flex-col gap-3">
                {education.map((entry, i) => (
                  <EducationRow
                    key={i}
                    entry={entry}
                    index={i}
                    disabled={submitting}
                    onChange={patchEdu}
                    onRemove={removeEdu}
                  />
                ))}
              </div>
              {education.length < 5 && (
                <button
                  type="button"
                  onClick={() => setEducation((prev) => [...prev, emptyEdu()])}
                  disabled={submitting}
                  aria-label="Add education"
                  className="mt-3 w-full min-h-[44px] rounded-control border border-dashed border-hairline-subtle text-sm text-secondary hover:border-ink/40 hover:text-ink transition-colors disabled:opacity-60"
                >
                  + Add education
                </button>
              )}
            </div>

            {/* ---- Consent ---- */}
            <ConsentBox
              id="talent-consent"
              checked={consentAccepted}
              onChange={setConsentAccepted}
              label="I consent to Carnet processing my profile data to generate ecosystem introductions."
              details="Your contact details stay private until both sides accept an introduction. You can withdraw consent at any time from account settings."
              disabled={submitting}
            />

            <div className={styles.buttonRow}>
              <Button type="submit" variant="secondary" disabled={submitting}>
                {submitting ? 'Saving…' : 'Save profile'}
              </Button>
            </div>
          </div>
        </form>

        {/* Sidebar status card */}
        <aside className="flex flex-col gap-6">
        <div className={styles.sidebarCard}>
          <div className={styles.sidebarTitle}>Profile status</div>

          <div className={styles.checklist}>
            <div className={styles.checklistItem}>
              <span className={talentProfile ? styles.checkIconSuccess : styles.checkIconDash}>
                {talentProfile ? '✓' : '-'}
              </span>
              <span>Job seeker profile active</span>
            </div>
            <div className={styles.checklistItem}>
              <span className={ecosystemProfile ? styles.checkIconSuccess : styles.checkIconDash}>
                {ecosystemProfile ? '✓' : '-'}
              </span>
              <span>Matching profile active</span>
            </div>
            <div className={styles.checklistItem}>
              <span className={githubUrl ? styles.checkIconSuccess : styles.checkIconPending} />
              <span>GitHub URL added</span>
            </div>
            <div className={styles.checklistItem}>
              <span className={linkedinUrl ? styles.checkIconSuccess : styles.checkIconPending} />
              <span>LinkedIn URL added</span>
            </div>
            <div className={styles.checklistItem}>
              <span className={experience.length > 0 ? styles.checkIconSuccess : styles.checkIconPending} />
              <span>Experience added</span>
            </div>
            <div className={styles.checklistItem}>
              <span className={education.length > 0 ? styles.checkIconSuccess : styles.checkIconPending} />
              <span>Education added</span>
            </div>
          </div>

          {/* Privacy note */}
          <div
            className="p-3 rounded-control bg-fill border border-hairline-subtle flex items-start gap-2"
            aria-label="Privacy note"
          >
            <svg className="w-4 h-4 shrink-0 mt-0.5 text-accent" fill="none" viewBox="0 0 16 16" stroke="currentColor" strokeWidth={1.75} aria-hidden>
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 2l1.5 3H13l-2.75 2 1 3L8 8.5 4.75 10l1-3L3 5h3.5L8 2z" />
            </svg>
            <p className={styles.fieldHint} style={{ marginTop: 0 }}>
              Contact details are hidden until both sides accept an introduction.
            </p>
          </div>
        </div>

        <ProfileSidebarGuides
          role="talent"
          completion={computeProfileCompletion({
            role: 'talent',
            talentProfile,
            ecosystemProfile,
          })}
        />
        </aside>
      </div>
    </div>
  );
}
