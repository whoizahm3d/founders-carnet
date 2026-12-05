'use client';

/**
 * Founder Startup Profile (/founder/profile)
 * Allows founders to view, create, and update their startup profile and
 * submit verification requests for human review (FR-1, FR-17, FR-24).
 * Types strictly mapped to backend schemas (StartupRead, StartupCreate, StartupUpdate, FounderProfileRead).
 */

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { PageHeader } from '@/components/layout/PageHeader';
import { Input, Textarea, Select, Button, Spinner, DossierStrip, FormMessage } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import { clearRegistrationProfileDraft, readRegistrationProfileDraft } from '@/lib/registrationProfileDraft';
import type {
  StartupRead,
  StartupStage,
  WorkMode,
  FounderProfileRead,
  StartupVerificationRead,
} from '@/types/founder';
import styles from './FounderProfile.module.css';

const SECTOR_OPTIONS = [
  { value: '', label: 'Select a sector' },
  { value: 'fintech', label: 'Fintech' },
  { value: 'edtech', label: 'Edtech' },
  { value: 'healthtech', label: 'Healthtech' },
  { value: 'saas', label: 'SaaS' },
  { value: 'aiml', label: 'AI/ML' },
  { value: 'ecommerce', label: 'E-commerce tech' },
  { value: 'agritech', label: 'Agritech' },
];

const STAGE_OPTIONS = [
  { value: '', label: 'Select a stage' },
  { value: 'idea', label: 'Idea' },
  { value: 'mvp', label: 'MVP / Prototype' },
  { value: 'growth', label: 'Early growth' },
  { value: 'scaling', label: 'Scaling' },
];

const WORK_MODE_OPTIONS = [
  { value: '', label: 'Not set' },
  { value: 'onsite', label: 'Onsite' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'remote', label: 'Remote' },
];

export default function FounderProfilePage() {
  const { user } = useAuth();
  const [startup, setStartup] = useState<StartupRead | null>(null);
  const [verification, setVerification] = useState<StartupVerificationRead | null>(null);

  // Form field states
  const [startupName, setStartupName] = useState('');
  const [oneLine, setOneLine] = useState('');
  const [sector, setSector] = useState('');
  const [stage, setStage] = useState<StartupStage | ''>('');
  const [location, setLocation] = useState('');
  const [businessModel, setBusinessModel] = useState('');
  const [tractionSummary, setTractionSummary] = useState('');
  const [customerCount, setCustomerCount] = useState<string>('');
  const [teamSize, setTeamSize] = useState<string>('');
  const [teamSizeError, setTeamSizeError] = useState<string>('');
  const [isRegistered, setIsRegistered] = useState<boolean>(false);
  const [offeredSalaryMin, setOfferedSalaryMin] = useState<string>('');
  const [offeredSalaryMax, setOfferedSalaryMax] = useState<string>('');
  const [salaryError, setSalaryError] = useState<string>('');
  const [workMode, setWorkMode] = useState<WorkMode | ''>('');
  const [skillsText, setSkillsText] = useState('');
  const [productLink, setProductLink] = useState('');
  const [bio, setBio] = useState('');
  const [verificationNote, setVerificationNote] = useState('');

  // UI status states
  const [isLoading, setIsLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [savedMessage, setSavedMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const token = authStorage.getToken();

    async function loadData() {
      try {
        setIsLoading(true);
        setError('');

        // 1. Fetch founder profile (may 404 if first-time founder)
        let founderProfile: FounderProfileRead | null = null;
        try {
          founderProfile = await api.get<FounderProfileRead>('/founders/me/profile', { token });
        } catch (err) {
          if (err instanceof ApiError && err.status === 404) {
            founderProfile = null;
          } else {
            throw err;
          }
        }

        if (!cancelled && founderProfile) {
          if (founderProfile.bio) setBio(founderProfile.bio);
          if (founderProfile.location) setLocation(founderProfile.location);
        }

        // 2. Fetch founder startups
        const startups = await api.get<StartupRead[]>('/founders/me/startups', { token });
        const activeStartup = startups.length > 0 ? startups[0] : null;
        if (!cancelled) {
          setStartup(activeStartup);
          if (!activeStartup && user) {
            const draft = readRegistrationProfileDraft(user.id, user.role);
            if (draft) {
              setSector(draft.sector);
              setStage((draft.stages[0] as StartupStage | undefined) ?? '');
              setSkillsText(draft.skills.join(', '));
            }
          }
        }

        if (activeStartup) {
          if (!cancelled) {
            setStartupName(activeStartup.name);
            setOneLine(activeStartup.description);
            setSector(activeStartup.sector || '');
            setStage(activeStartup.stage || '');
            if (activeStartup.location) setLocation(activeStartup.location);
            setBusinessModel(activeStartup.business_model || '');
            setTractionSummary(activeStartup.traction_summary || '');
            setCustomerCount(activeStartup.customer_count != null ? String(activeStartup.customer_count) : '');
            setTeamSize(activeStartup.team_size != null ? String(activeStartup.team_size) : '');
            setIsRegistered(Boolean(activeStartup.is_registered));
            setOfferedSalaryMin(
              activeStartup.offered_salary_min != null ? String(activeStartup.offered_salary_min) : ''
            );
            setOfferedSalaryMax(
              activeStartup.offered_salary_max != null ? String(activeStartup.offered_salary_max) : ''
            );
            setWorkMode(activeStartup.work_mode ?? '');
            setSkillsText((activeStartup.skills || []).join(', '));
          }

          // 3. Fetch verification request status
          try {
            const verif = await api.get<StartupVerificationRead>(
              `/founders/me/startups/${activeStartup.id}/verification-request`,
              { token }
            );
            if (!cancelled) {
              setVerification(verif);
            }
          } catch (verifErr) {
            if (verifErr instanceof ApiError && verifErr.status === 404) {
              if (!cancelled) setVerification(null);
            } else {
              throw verifErr;
            }
          }
        }
      } catch (err) {
        if (!cancelled) {
          if (err instanceof ApiError) {
            setError(err.detail || 'Unable to load profile data.');
          } else {
            setError(err instanceof Error ? err.message : 'Failed to load profile.');
          }
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    loadData();
    return () => { cancelled = true; };
  }, [user]);

  const parseSkills = (text: string): string[] => {
    return text
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  };

  const validateTeamSize = (): number | null => {
    const trimmed = teamSize.trim();
    if (!trimmed || !/^\d+$/.test(trimmed)) {
      setTeamSizeError('Team size must be a whole number from 1 to 200.');
      return null;
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (parsed < 1 || parsed > 200) {
      setTeamSizeError('Team size must be a whole number from 1 to 200.');
      return null;
    }
    setTeamSizeError('');
    return parsed;
  };

  const validateOfferedSalary = (): { min: number | null; max: number | null } | null => {
    const minTrimmed = offeredSalaryMin.trim();
    const maxTrimmed = offeredSalaryMax.trim();
    const minVal = minTrimmed === '' ? null : Number(minTrimmed);
    const maxVal = maxTrimmed === '' ? null : Number(maxTrimmed);

    if (minVal !== null && (!Number.isFinite(minVal) || minVal < 0)) {
      setSalaryError('Offered salary must be a non-negative number.');
      return null;
    }
    if (maxVal !== null && (!Number.isFinite(maxVal) || maxVal < 0)) {
      setSalaryError('Offered salary must be a non-negative number.');
      return null;
    }
    if (minVal !== null && maxVal !== null && minVal > maxVal) {
      setSalaryError('Offered salary maximum must be at least minimum.');
      return null;
    }
    setSalaryError('');
    return { min: minVal, max: maxVal };
  };

  const persistProfileAndStartup = async (): Promise<StartupRead> => {
    if (!sector || !stage) {
      throw new Error('Please select a sector and startup stage.');
    }
    const token = authStorage.getToken();

    // 1. Ensure founder profile exists / updated
    await api.put<FounderProfileRead>('/founders/me/profile', {
      bio: bio.trim() || null,
      location: location.trim() || null,
      consent_accepted: true,
    }, { token });

    const parsedSkills = parseSkills(skillsText);
    const parsedCustomerCount = parseInt(customerCount, 10) || 0;
    const parsedTeamSize = Number.parseInt(teamSize.trim(), 10);
    const parsedSalaryMin = offeredSalaryMin.trim() === '' ? null : Number(offeredSalaryMin.trim());
    const parsedSalaryMax = offeredSalaryMax.trim() === '' ? null : Number(offeredSalaryMax.trim());

    // 2. Create or update startup
    let savedStartup: StartupRead;
    if (startup) {
      savedStartup = await api.patch<StartupRead>(`/founders/me/startups/${startup.id}`, {
        name: startupName.trim(),
        description: oneLine.trim(),
        sector,
        stage,
        location: location.trim(),
        business_model: businessModel.trim(),
        traction_summary: tractionSummary.trim(),
        customer_count: parsedCustomerCount,
        team_size: parsedTeamSize,
        is_registered: isRegistered,
        offered_salary_min: parsedSalaryMin,
        offered_salary_max: parsedSalaryMax,
        work_mode: workMode || null,
        skills: parsedSkills,
      }, { token });
    } else {
      savedStartup = await api.post<StartupRead>('/founders/me/startups', {
        name: startupName.trim(),
        description: oneLine.trim(),
        sector,
        stage,
        location: location.trim(),
        business_model: businessModel.trim(),
        traction_summary: tractionSummary.trim(),
        customer_count: parsedCustomerCount,
        team_size: parsedTeamSize,
        is_registered: isRegistered,
        offered_salary_min: parsedSalaryMin,
        offered_salary_max: parsedSalaryMax,
        work_mode: workMode || null,
        skills: parsedSkills,
      }, { token });
    }

    setStartup(savedStartup);
    if (user) clearRegistrationProfileDraft(user.id, user.role);
    return savedStartup;
  };

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSavedMessage('');

    if (!startupName.trim() || !oneLine.trim()) {
      setError('Please provide a startup name and one-line description.');
      return;
    }

    if (!sector || !stage) {
      setError('Please select a sector and startup stage.');
      return;
    }

    if (validateTeamSize() === null) {
      setError('Team size must be a whole number from 1 to 200.');
      return;
    }

    if (validateOfferedSalary() === null) {
      setError('Please enter a valid offered salary range in PKR.');
      return;
    }

    try {
      setSubmitting(true);
      await persistProfileAndStartup();
      setSavedMessage('Profile saved successfully.');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fieldErrors?.team_size) {
          setTeamSizeError(err.fieldErrors.team_size);
        }
        const apiSalaryError =
          err.fieldErrors?.offered_salary_max || err.fieldErrors?.offered_salary_min;
        if (apiSalaryError) {
          setSalaryError(apiSalaryError);
        }
        setError(err.detail || 'Failed to save profile. Please check your inputs.');
      } else {
        setError(err instanceof Error ? err.message : 'Failed to save profile.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSavedMessage('');

    const trimmedNote = verificationNote.trim();
    if (!trimmedNote) {
      setError('Please provide a note for the reviewer.');
      return;
    }

    if (!startupName.trim() || !oneLine.trim() || !businessModel.trim() || !location.trim()) {
      setError('Please complete startup name, description, stage, location, and business model before submitting.');
      return;
    }

    if (validateTeamSize() === null) {
      setError('Team size must be a whole number from 1 to 200.');
      return;
    }

    if (validateOfferedSalary() === null) {
      setError('Please enter a valid offered salary range in PKR.');
      return;
    }

    try {
      setSubmitting(true);
      const activeStartup = await persistProfileAndStartup();
      const token = authStorage.getToken();

      const verif = await api.post<StartupVerificationRead>(
        `/founders/me/startups/${activeStartup.id}/verification-request`,
        {
          note: trimmedNote,
        },
        { token }
      );

      setVerification(verif);
      setSavedMessage('Profile submitted for human verification review.');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fieldErrors?.team_size) {
          setTeamSizeError(err.fieldErrors.team_size);
        }
        const apiSalaryError =
          err.fieldErrors?.offered_salary_max || err.fieldErrors?.offered_salary_min;
        if (apiSalaryError) {
          setSalaryError(apiSalaryError);
        }
        if (err.status === 409) {
          setError('Your startup is already under review.');
        } else {
          setError(err.detail || 'Failed to submit verification request.');
        }
      } else {
        setError(err instanceof Error ? err.message : 'Submission failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="w-full flex items-center justify-center py-20">
        <Spinner size="large" />
      </div>
    );
  }

  const founderDisplayName = user?.fullName || 'Startup founder';
  const initials = user?.fullName
    ? user.fullName
        .split(' ')
        .map((n) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'FC';
  const currentCompany = startupName || startup?.name || 'Your startup';
  const currentSector = sector ? sector.charAt(0).toUpperCase() + sector.slice(1) : '-';
  const currentStage = stage ? stage.charAt(0).toUpperCase() + stage.slice(1) : '-';
  const currentLocation = location || '';

  const reviewStatusLabel = verification
    ? verification.status === 'approved'
      ? 'Verified'
      : verification.status === 'rejected'
        ? 'Rejected'
        : 'Pending review'
    : 'Not submitted';

  return (
    <div className={styles.container}>
      {/* 1. Dossier Context Strip */}
      <DossierStrip
        label={currentLocation ? `Startup founder workspace · ${currentLocation} Corridor` : 'Startup founder workspace'}
        context={currentCompany ? `${currentCompany.toUpperCase()}${sector ? ` · ${sector.toUpperCase()}` : ''}` : undefined}
        noticeLabel="Mutual Acceptance"
        noticeText="Contact details stay hidden until both sides accept"
      />

      <PageHeader
        title="Startup profile"
        subtitle="Manage your startup details, traction metrics, and verification status."
        action={
          <span
            className={`${styles.pendingBadge} ${
              verification?.status === 'approved'
                ? 'bg-status-success-wash text-status-success border-status-success/20'
                : verification?.status === 'rejected'
                  ? 'bg-status-error-wash text-status-error border-status-error/20'
                  : ''
            }`}
          >
            {reviewStatusLabel}
          </span>
        }
      />

      {error && (
        <FormMessage variant="error">
          {error}
        </FormMessage>
      )}

      {savedMessage && (
        <FormMessage variant="success">
          {savedMessage}
        </FormMessage>
      )}

      <div className={styles.twoColumnLayout}>
        {/* Left Column: Hero identity card + Form */}
        <div className={styles.leftColumn}>
          {/* Identity Hero Deck matching Stitch reference */}
          <div className={styles.heroCard}>
            <div className={styles.heroGlow} />
            <div className={styles.heroTopRow}>
              <div className={styles.avatarContainer}>
                <span>{initials}</span>
                <span className={styles.avatarRoleTag}>Startup founder</span>
              </div>
              <div className={styles.heroIdentity}>
                <span className={styles.verifiedLabel}>
                  Profile Summary • {currentCompany}
                </span>
                <h2 className={styles.founderName}>{founderDisplayName}</h2>
                <p className={styles.executiveTitle}>
                  Startup founder &amp; Chief Executive <span className={styles.italicAccent}>at</span> {currentCompany}
                </p>
                <div className={styles.locationAnchor}>
                  <span>{currentLocation ? `${currentLocation}, Pakistan` : 'Pakistan'}</span>
                  <span>{'//'}</span>
                  <span>Venture Profile</span>
                </div>
                <div className={styles.tagsRibbon}>
                  {sector && <span className={styles.ribbonTag}>{currentSector}</span>}
                  {stage && <span className={styles.ribbonTag}>{currentStage} Stage</span>}
                  {currentLocation && <span className={styles.ribbonTag}>{currentLocation} Hub</span>}
                  <span className={styles.ribbonTag}>Verified Account</span>
                </div>
              </div>
            </div>
          </div>

          {/* Main Edit Form Card */}
          <form className={styles.formCard} onSubmit={handleSaveDraft} noValidate>
            <div className={styles.formCardHeader}>
              <h3 className={styles.formCardTitle}>Venture &amp; profile details</h3>
              <p className={styles.formCardSubtitle}>
                Update your startup parameters and review notes for ecosystem matchmaking.
              </p>
            </div>
          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel} htmlFor="startup-name">
              Startup name <span className="text-status-error">*</span>
            </label>
            <Input
              id="startup-name"
              value={startupName}
              onChange={(e) => setStartupName(e.target.value)}
              placeholder="e.g. Your startup name"
              disabled={submitting}
              required
            />
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel} htmlFor="one-line">
              One-line description <span className="text-status-error">*</span>
            </label>
            <Input
              id="one-line"
              value={oneLine}
              onChange={(e) => setOneLine(e.target.value)}
              placeholder="e.g. Automated accounting workflows for e-commerce teams"
              disabled={submitting}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="sector-select">
                Sector <span className="text-status-error">*</span>
              </label>
              <Select
                id="sector-select"
                value={sector}
                onChange={(e) => setSector(e.target.value)}
                options={SECTOR_OPTIONS}
                disabled={submitting}
              />
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="stage-select">
                Operating stage <span className="text-status-error">*</span>
              </label>
              <Select
                id="stage-select"
                value={stage}
                onChange={(e) => setStage(e.target.value as StartupStage)}
                options={STAGE_OPTIONS}
                disabled={submitting}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="location-input">
                Hub location <span className="text-status-error">*</span>
              </label>
              <Input
                id="location-input"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Karachi"
                disabled={submitting}
                required
              />
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="customer-count-input">
                Customer count <span className="text-status-error">*</span>
              </label>
              <Input
                id="customer-count-input"
                type="number"
                min={0}
                value={customerCount}
                onChange={(e) => setCustomerCount(e.target.value)}
                placeholder="0"
                disabled={submitting}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="team-size-input">
                Team size <span className="text-status-error">*</span>
              </label>
              <Input
                id="team-size-input"
                type="number"
                min={1}
                max={200}
                step={1}
                value={teamSize}
                onChange={(e) => {
                  setTeamSize(e.target.value);
                  if (teamSizeError) setTeamSizeError('');
                }}
                error={teamSizeError || undefined}
                placeholder="1"
                disabled={submitting}
                required
              />
            </div>

            <div className={styles.fieldGroup}>
              <label
                htmlFor="is-registered-checkbox"
                className="flex items-center gap-3 min-h-[44px] px-3.5 py-2.5 rounded-control bg-fill border border-hairline-subtle cursor-pointer select-none"
              >
                <input
                  id="is-registered-checkbox"
                  type="checkbox"
                  checked={isRegistered}
                  onChange={(e) => setIsRegistered(e.target.checked)}
                  disabled={submitting}
                  className="h-5 w-5 rounded border-input-border text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                />
                <span className="font-sans text-sm font-medium text-ink">
                  Registered with SECP or NTN
                </span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="offered-salary-min-input">
                Offered salary, minimum (PKR per month)
              </label>
              <Input
                id="offered-salary-min-input"
                type="number"
                min={0}
                step="any"
                value={offeredSalaryMin}
                onChange={(e) => {
                  setOfferedSalaryMin(e.target.value);
                  if (salaryError) setSalaryError('');
                }}
                error={salaryError || undefined}
                placeholder="e.g. 80000"
                disabled={submitting}
              />
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="offered-salary-max-input">
                Offered salary, maximum (PKR per month)
              </label>
              <Input
                id="offered-salary-max-input"
                type="number"
                min={0}
                step="any"
                value={offeredSalaryMax}
                onChange={(e) => {
                  setOfferedSalaryMax(e.target.value);
                  if (salaryError) setSalaryError('');
                }}
                error={salaryError || undefined}
                placeholder="e.g. 200000"
                disabled={submitting}
              />
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="work-mode-select">
                Work mode
              </label>
              <Select
                id="work-mode-select"
                value={workMode}
                onChange={(e) => setWorkMode(e.target.value as WorkMode | '')}
                options={WORK_MODE_OPTIONS}
                disabled={submitting}
              />
            </div>
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel} htmlFor="business-model-desc">
              Business model <span className="text-status-error">*</span>
            </label>
            <Textarea
              id="business-model-desc"
              value={businessModel}
              onChange={(e) => setBusinessModel(e.target.value)}
              placeholder="Describe customer persona, pricing model, and unit economics"
              rows={3}
              disabled={submitting}
              required
            />
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel} htmlFor="traction-desc">
              Traction summary <span className="text-status-error">*</span>
            </label>
            <Textarea
              id="traction-desc"
              value={tractionSummary}
              onChange={(e) => setTractionSummary(e.target.value)}
              placeholder="State pilots, active merchants, repeat usage, or revenue milestones"
              rows={3}
              disabled={submitting}
              required
            />
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel} htmlFor="skills-input">
              Hiring or team skills
            </label>
            <Input
              id="skills-input"
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              placeholder="e.g. Python, React, Financial operations, Product design"
              disabled={submitting}
            />
            <span className={styles.fieldHint}>
              Comma-separated skills used for ecosystem matching with job seekers and mentors.
            </span>
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel} htmlFor="founder-bio">
              Startup founder bio (optional)
            </label>
            <Textarea
              id="founder-bio"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Brief background on the founding team and relevant domain experience"
              rows={2}
              disabled={submitting}
            />
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel} htmlFor="portfolio-link">
              Portfolio or product link (optional)
            </label>
            <Input
              id="portfolio-link"
              type="url"
              value={productLink}
              onChange={(e) => setProductLink(e.target.value)}
              placeholder="https://"
              disabled={submitting}
            />
            <span className={styles.fieldHint}>
              This link is optional. If provided, automated checks verify reachability and consistency with your profile. Used only for verification review, never shared publicly.
            </span>
          </div>

          {/* Verification note or pending status display */}
          {verification?.status === 'pending' ? (
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>
                Submitted note for reviewer
              </label>
              <div
                id="submitted-verification-note"
                className="w-full px-3.5 py-2.5 rounded-control bg-fill/50 text-text-secondary font-sans text-sm border border-hairline whitespace-pre-wrap leading-relaxed"
              >
                {verification.note}
              </div>
            </div>
          ) : (
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="verification-note">
                Note for the reviewer <span className="text-status-error">*</span>
              </label>
              <Textarea
                id="verification-note"
                value={verificationNote}
                onChange={(e) => setVerificationNote(e.target.value)}
                placeholder="State your business verification background, registration details, or any context for the reviewer"
                rows={3}
                maxLength={2000}
                disabled={submitting}
                required
              />
              <span className={styles.fieldHint}>
                Required for submitting verification review. Maximum 2000 characters.
              </span>
            </div>
          )}

          <div className={styles.buttonRow}>
            <Button
              type="submit"
              variant="secondary"
              disabled={submitting}
            >
              {submitting ? 'Saving...' : 'Save profile'}
            </Button>
            {verification?.status !== 'pending' && (
              <Button
                type="button"
                variant="primary"
                onClick={handleSubmitReview}
                disabled={submitting || !verificationNote.trim()}
              >
                {submitting ? 'Submitting...' : 'Submit for review'}
              </Button>
            )}
          </div>
        </form>
        </div>

        {/* Right review status card */}
        <div className={styles.sidebarColumn}>
          <div className={styles.sidebarCard}>
            <div className={styles.sidebarTitle}>Review status</div>
            <span
              className={`${styles.pendingBadge} ${
                verification?.status === 'approved'
                  ? 'bg-status-success-wash text-status-success border-status-success/20'
                  : verification?.status === 'rejected'
                    ? 'bg-status-error-wash text-status-error border-status-error/20'
                    : ''
              }`}
            >
              {reviewStatusLabel}
            </span>

            {verification?.status === 'rejected' && verification.reason && (
              <div className="p-3 rounded-control bg-status-error-wash border border-status-error/20 text-xs text-status-error leading-relaxed">
                <span className="font-semibold block mb-1">Reviewer reason:</span>
                {verification.reason}
              </div>
            )}

            <p className={styles.reviewExplainer}>
              Most profiles are verified quickly. Profiles requiring further verification receive a thorough human review.
            </p>

            <div className={styles.checklist}>
              <div className={styles.checklistItem}>
                <span className={verification?.status === 'approved' ? styles.checkIconSuccess : styles.checkIconDash}>
                  {verification?.status === 'approved' ? '✓' : '-'}
                </span>
                <span>Startup verification</span>
              </div>
              <div className={styles.checklistItem}>
                <span className={startup ? styles.checkIconSuccess : styles.checkIconDash}>
                  {startup ? '✓' : '-'}
                </span>
                <span>Profile registered</span>
              </div>
              <div className={styles.checklistItem}>
                <span className={productLink ? styles.checkIconSuccess : styles.checkIconPending}>
                  {productLink ? '✓' : ''}
                </span>
                <span>Product link added</span>
              </div>
            </div>

            <p className={styles.reviewNote}>
              Your readiness score and pitch simulator remain accessible before review completes.
            </p>
          </div>

          {/* Enterprise Summary Card */}
          <div className={styles.enterpriseCard}>
            <div className={styles.enterpriseHeader}>
              <span>Venture Entity</span>
              <span>{currentCompany}</span>
            </div>
            <div className={styles.enterpriseGrid}>
              <div className={styles.factCell}>
                <span className={styles.factLabel}>Sector</span>
                <span className={styles.factValue}>{currentSector}</span>
              </div>
              <div className={styles.factCell}>
                <span className={styles.factLabel}>Stage</span>
                <span className={styles.factValue}>{currentStage}</span>
              </div>
              <div className={styles.factCell}>
                <span className={styles.factLabel}>Hub</span>
                <span className={styles.factValue}>{currentLocation}</span>
              </div>
              <div className={styles.factCell}>
                <span className={styles.factLabel}>Customers</span>
                <span className={styles.factValue}>{customerCount || '0'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
