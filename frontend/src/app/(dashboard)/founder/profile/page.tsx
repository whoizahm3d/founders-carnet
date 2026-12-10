'use client';

/**
 * Founder Startup Profile (/founder/profile)
 * Allows founders to view, create, and update their startup profile and
 * submit verification requests for human review (FR-1, FR-17, FR-24).
 * Types strictly mapped to backend schemas (StartupRead, StartupCreate, StartupUpdate, FounderProfileRead).
 */

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { PageHeader } from '@/components/layout/PageHeader';
import { Input, Textarea, Select, Button, Spinner, FormMessage } from '@/components/ui';
import { ProfileHeroCard } from '@/components/ui/ProfileHeroCard';
import { ProfileSidebarGuides } from '@/components/ui/ProfileSidebarGuides';
import { computeProfileCompletion } from '@/lib/profileCompletion';
import { api, ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import { clearRegistrationProfileDraft, readRegistrationProfileDraft } from '@/lib/registrationProfileDraft';
import { PROFILE_SECTOR_OPTIONS } from '@/lib/sectors';
import type {
  StartupRead,
  StartupStage,
  WorkMode,
  FounderProfileRead,
  StartupVerificationRead,
} from '@/types/founder';
import styles from './FounderProfile.module.css';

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
  const { showToast } = useToast();
  const [startup, setStartup] = useState<StartupRead | null>(null);
  const [verification, setVerification] = useState<StartupVerificationRead | null>(null);

  // Form field states
  const [startupName, setStartupName] = useState('');
  const [oneLine, setOneLine] = useState('');
  const [problem, setProblem] = useState('');
  const [targetUsers, setTargetUsers] = useState('');
  const [solution, setSolution] = useState('');
  const [market, setMarket] = useState('');
  const [competitors, setCompetitors] = useState('');
  const [sector, setSector] = useState('');
  const [stage, setStage] = useState<StartupStage | ''>('');
  const [location, setLocation] = useState('');
  const [businessModel, setBusinessModel] = useState('');
  const [tractionSummary, setTractionSummary] = useState('');
  const [teamSummary, setTeamSummary] = useState('');
  const [growthPlan, setGrowthPlan] = useState('');
  const [customerCount, setCustomerCount] = useState<string>('');
  const [teamSize, setTeamSize] = useState<string>('');
  const [teamSizeError, setTeamSizeError] = useState<string>('');
  const [monthlyRevenue, setMonthlyRevenue] = useState<string>('');
  const [investorsApproached, setInvestorsApproached] = useState<string>('');
  const [fundingRaised, setFundingRaised] = useState<string>('');
  const [fundingNeedMin, setFundingNeedMin] = useState<string>('');
  const [fundingNeedMax, setFundingNeedMax] = useState<string>('');
  const [financialsError, setFinancialsError] = useState<string>('');
  const [optionalFinancialsOpen, setOptionalFinancialsOpen] = useState(false);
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
            setProblem(activeStartup.problem || '');
            setTargetUsers(activeStartup.target_users || '');
            setSolution(activeStartup.solution || '');
            setMarket(activeStartup.market || '');
            setCompetitors(activeStartup.competitors || '');
            setSector(activeStartup.sector || '');
            setStage(activeStartup.stage || '');
            if (activeStartup.location) setLocation(activeStartup.location);
            setBusinessModel(activeStartup.business_model || '');
            setTractionSummary(activeStartup.traction_summary || '');
            setTeamSummary(activeStartup.team_summary || '');
            setGrowthPlan(activeStartup.growth_plan || '');
            setCustomerCount(activeStartup.customer_count != null ? String(activeStartup.customer_count) : '');
            setTeamSize(activeStartup.team_size != null ? String(activeStartup.team_size) : '');
            setMonthlyRevenue(
              activeStartup.monthly_revenue != null ? String(activeStartup.monthly_revenue) : ''
            );
            setInvestorsApproached(
              activeStartup.investors_approached != null ? String(activeStartup.investors_approached) : ''
            );
            setFundingRaised(
              activeStartup.funding_raised != null ? String(activeStartup.funding_raised) : ''
            );
            setFundingNeedMin(
              activeStartup.funding_need_min != null ? String(activeStartup.funding_need_min) : ''
            );
            setFundingNeedMax(
              activeStartup.funding_need_max != null ? String(activeStartup.funding_need_max) : ''
            );
            setOptionalFinancialsOpen(activeStartup.stage !== 'idea');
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

  const validateRevenueAndFunding = (): {
    monthlyRevenue: number | null;
    investorsApproached: number | null;
    fundingRaised: number | null;
    fundingNeedMin: number | null;
    fundingNeedMax: number | null;
  } | null => {
    const monthlyRevenueValue = monthlyRevenue.trim() === '' ? null : Number(monthlyRevenue.trim());
    const investorsApproachedValue =
      investorsApproached.trim() === '' ? null : Number(investorsApproached.trim());
    const fundingRaisedValue = fundingRaised.trim() === '' ? null : Number(fundingRaised.trim());
    const fundingNeedMinValue = fundingNeedMin.trim() === '' ? null : Number(fundingNeedMin.trim());
    const fundingNeedMaxValue = fundingNeedMax.trim() === '' ? null : Number(fundingNeedMax.trim());

    if (monthlyRevenueValue !== null && (!Number.isFinite(monthlyRevenueValue) || monthlyRevenueValue < 0)) {
      setFinancialsError('Monthly revenue must be a non-negative number.');
      return null;
    }
    if (
      investorsApproachedValue !== null &&
      (!Number.isInteger(investorsApproachedValue) || investorsApproachedValue < 0)
    ) {
      setFinancialsError('Investors approached must be a non-negative whole number.');
      return null;
    }
    if (fundingRaisedValue !== null && (!Number.isFinite(fundingRaisedValue) || fundingRaisedValue < 0)) {
      setFinancialsError('Funding raised must be a non-negative number.');
      return null;
    }
    if (fundingNeedMinValue !== null && (!Number.isFinite(fundingNeedMinValue) || fundingNeedMinValue < 0)) {
      setFinancialsError('Funding need must be a non-negative number.');
      return null;
    }
    if (fundingNeedMaxValue !== null && (!Number.isFinite(fundingNeedMaxValue) || fundingNeedMaxValue < 0)) {
      setFinancialsError('Funding need must be a non-negative number.');
      return null;
    }
    if (
      fundingNeedMinValue !== null &&
      fundingNeedMaxValue !== null &&
      fundingNeedMaxValue < fundingNeedMinValue
    ) {
      setFinancialsError('Funding need maximum must be at least minimum.');
      return null;
    }

    setFinancialsError('');
    return {
      monthlyRevenue: monthlyRevenueValue,
      investorsApproached: investorsApproachedValue,
      fundingRaised: fundingRaisedValue,
      fundingNeedMin: fundingNeedMinValue,
      fundingNeedMax: fundingNeedMaxValue,
    };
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
    const parsedFinancials = validateRevenueAndFunding();
    if (!parsedFinancials) {
      throw new Error('Please enter valid revenue and funding amounts.');
    }

    // 2. Create or update startup
    let savedStartup: StartupRead;
    if (startup) {
      savedStartup = await api.patch<StartupRead>(`/founders/me/startups/${startup.id}`, {
        name: startupName.trim(),
        description: oneLine.trim(),
        problem: problem.trim() || null,
        target_users: targetUsers.trim() || null,
        solution: solution.trim() || null,
        market: market.trim() || null,
        competitors: competitors.trim() || null,
        sector,
        stage,
        location: location.trim(),
        business_model: businessModel.trim(),
        traction_summary: tractionSummary.trim(),
        team_summary: teamSummary.trim() || null,
        growth_plan: growthPlan.trim() || null,
        customer_count: parsedCustomerCount,
        monthly_revenue: parsedFinancials.monthlyRevenue,
        investors_approached: parsedFinancials.investorsApproached,
        funding_raised: parsedFinancials.fundingRaised,
        funding_need_min: parsedFinancials.fundingNeedMin,
        funding_need_max: parsedFinancials.fundingNeedMax,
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
        problem: problem.trim() || null,
        target_users: targetUsers.trim() || null,
        solution: solution.trim() || null,
        market: market.trim() || null,
        competitors: competitors.trim() || null,
        sector,
        stage,
        location: location.trim(),
        business_model: businessModel.trim(),
        traction_summary: tractionSummary.trim(),
        team_summary: teamSummary.trim() || null,
        growth_plan: growthPlan.trim() || null,
        customer_count: parsedCustomerCount,
        monthly_revenue: parsedFinancials.monthlyRevenue,
        investors_approached: parsedFinancials.investorsApproached,
        funding_raised: parsedFinancials.fundingRaised,
        funding_need_min: parsedFinancials.fundingNeedMin,
        funding_need_max: parsedFinancials.fundingNeedMax,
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

    if (validateRevenueAndFunding() === null) {
      setError('Please enter valid revenue and funding amounts.');
      return;
    }

    try {
      setSubmitting(true);
      await persistProfileAndStartup();
      showToast('Profile saved successfully.', 'success');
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
        const apiFinancialsError =
          err.fieldErrors?.monthly_revenue ||
          err.fieldErrors?.investors_approached ||
          err.fieldErrors?.funding_raised ||
          err.fieldErrors?.funding_need_min ||
          err.fieldErrors?.funding_need_max;
        if (apiFinancialsError) {
          setFinancialsError(apiFinancialsError);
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

    if (validateRevenueAndFunding() === null) {
      setError('Please enter valid revenue and funding amounts.');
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
      showToast('Profile submitted for human verification review.', 'success');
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
        const apiFinancialsError =
          err.fieldErrors?.monthly_revenue ||
          err.fieldErrors?.investors_approached ||
          err.fieldErrors?.funding_raised ||
          err.fieldErrors?.funding_need_min ||
          err.fieldErrors?.funding_need_max;
        if (apiFinancialsError) {
          setFinancialsError(apiFinancialsError);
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
  const currentCompany = startupName.trim();
  const currentSector = sector ? sector.charAt(0).toUpperCase() + sector.slice(1) : '-';
  const currentStage = stage ? stage.charAt(0).toUpperCase() + stage.slice(1) : '-';
  const currentLocation = location.trim();

  const reviewStatusLabel = verification
    ? verification.status === 'approved'
      ? 'Approved'
      : verification.status === 'rejected'
        ? 'Rejected'
        : 'Under review'
    : 'Not submitted';

  const statusBadgeTone =
    verification?.status === 'approved'
      ? 'bg-[var(--surface-message-success)] text-[var(--color-message-text)] border-status-success/40'
      : verification?.status === 'rejected'
        ? 'bg-[var(--surface-message-error)] text-[var(--color-message-text)] border-status-error/40'
        : 'bg-fill text-ink border-hairline';

  return (
    <div className={styles.container}>
      <PageHeader
        title="Startup profile"
        subtitle="Manage your startup details, traction metrics, and verification status."
        caption="Contact details stay hidden until both sides accept."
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

      {/* Full-width Profile Summary (dark readiness-style card, single avatar) */}
      <ProfileHeroCard
        roleLabel="Startup founder"
        fullName={founderDisplayName}
        hasPhoto={user?.hasPhoto}
        initials={initials}
        subtitle={currentCompany || undefined}
        description={oneLine.trim() || undefined}
        location={currentLocation || undefined}
        tags={[
          sector ? currentSector : '',
          stage ? `${currentStage} Stage` : '',
          currentLocation || '',
        ].filter(Boolean)}
        statusLabel={reviewStatusLabel}
        statusVariant={
          verification?.status === 'approved'
            ? 'approved'
            : verification?.status === 'rejected'
              ? 'rejected'
              : verification
                ? 'pending'
                : 'neutral'
        }
      />

      <div className={styles.twoColumnLayout}>
        {/* Left Column: Form */}
        <div className={styles.leftColumn}>
          {/* Main Edit Form Card */}
          <form className={styles.formCard} onSubmit={handleSaveDraft} noValidate>
            <div className={styles.formCardHeader}>
              <h3 className={styles.formCardTitle}>Startup &amp; profile details</h3>
              <p className={styles.formCardSubtitle}>
                Update your startup details and review notes for ecosystem matching.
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
                options={PROFILE_SECTOR_OPTIONS}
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

          {stage === 'idea' && !optionalFinancialsOpen ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => setOptionalFinancialsOpen(true)}
              disabled={submitting}
            >
              Show optional revenue and funding fields
            </Button>
          ) : (
            <section className="space-y-4 pt-2" aria-labelledby="revenue-funding-heading">
              <div>
                <h4 id="revenue-funding-heading" className={styles.fieldLabel}>
                  Revenue and funding (optional)
                </h4>
                <p className={styles.fieldHint}>
                  Leave these blank if you are still at the idea or building stage.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel} htmlFor="monthly-revenue-input">
                    Monthly revenue (optional)
                  </label>
                  <Input
                    id="monthly-revenue-input"
                    type="number"
                    min={0}
                    step="any"
                    value={monthlyRevenue}
                    onChange={(e) => {
                      setMonthlyRevenue(e.target.value);
                      if (financialsError) setFinancialsError('');
                    }}
                    error={financialsError || undefined}
                    placeholder="e.g. 250000"
                    disabled={submitting}
                  />
                </div>

                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel} htmlFor="investors-approached-input">
                    Investors approached (optional)
                  </label>
                  <Input
                    id="investors-approached-input"
                    type="number"
                    min={0}
                    step={1}
                    value={investorsApproached}
                    onChange={(e) => {
                      setInvestorsApproached(e.target.value);
                      if (financialsError) setFinancialsError('');
                    }}
                    error={financialsError || undefined}
                    placeholder="e.g. 12"
                    disabled={submitting}
                  />
                </div>

                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel} htmlFor="funding-raised-input">
                    Funding raised (optional)
                  </label>
                  <Input
                    id="funding-raised-input"
                    type="number"
                    min={0}
                    step="any"
                    value={fundingRaised}
                    onChange={(e) => {
                      setFundingRaised(e.target.value);
                      if (financialsError) setFinancialsError('');
                    }}
                    error={financialsError || undefined}
                    placeholder="e.g. 1500000"
                    disabled={submitting}
                  />
                </div>

                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel} htmlFor="funding-need-min-input">
                    Funding need, minimum (optional)
                  </label>
                  <Input
                    id="funding-need-min-input"
                    type="number"
                    min={0}
                    step="any"
                    value={fundingNeedMin}
                    onChange={(e) => {
                      setFundingNeedMin(e.target.value);
                      if (financialsError) setFinancialsError('');
                    }}
                    error={financialsError || undefined}
                    placeholder="e.g. 1000000"
                    disabled={submitting}
                  />
                </div>

                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel} htmlFor="funding-need-max-input">
                    Funding need, maximum (optional)
                  </label>
                  <Input
                    id="funding-need-max-input"
                    type="number"
                    min={0}
                    step="any"
                    value={fundingNeedMax}
                    onChange={(e) => {
                      setFundingNeedMax(e.target.value);
                      if (financialsError) setFinancialsError('');
                    }}
                    error={financialsError || undefined}
                    placeholder="e.g. 3000000"
                    disabled={submitting}
                  />
                </div>
              </div>
            </section>
          )}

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

          <section className="space-y-4 pt-2" aria-labelledby="readiness-details-heading">
            <div>
              <h4 id="readiness-details-heading" className={styles.fieldLabel}>
                Readiness details (optional)
              </h4>
              <p className={styles.fieldHint}>
                Add detail where available to make your readiness assessment more specific.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel} htmlFor="problem-input">Problem (optional)</label>
                <Textarea id="problem-input" value={problem} onChange={(e) => setProblem(e.target.value)} rows={3} maxLength={2000} disabled={submitting} />
              </div>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel} htmlFor="target-users-input">Target users (optional)</label>
                <Textarea id="target-users-input" value={targetUsers} onChange={(e) => setTargetUsers(e.target.value)} rows={3} maxLength={2000} disabled={submitting} />
              </div>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel} htmlFor="solution-input">Solution (optional)</label>
                <Textarea id="solution-input" value={solution} onChange={(e) => setSolution(e.target.value)} rows={3} maxLength={2000} disabled={submitting} />
              </div>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel} htmlFor="market-input">Market (optional)</label>
                <Textarea id="market-input" value={market} onChange={(e) => setMarket(e.target.value)} rows={3} maxLength={2000} disabled={submitting} />
              </div>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel} htmlFor="competitors-input">Competitors (optional)</label>
                <Textarea id="competitors-input" value={competitors} onChange={(e) => setCompetitors(e.target.value)} rows={3} maxLength={2000} disabled={submitting} />
              </div>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel} htmlFor="team-summary-input">Team summary (optional)</label>
                <Textarea id="team-summary-input" value={teamSummary} onChange={(e) => setTeamSummary(e.target.value)} rows={3} maxLength={2000} disabled={submitting} />
              </div>
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="growth-plan-input">Growth plan (optional)</label>
              <Textarea id="growth-plan-input" value={growthPlan} onChange={(e) => setGrowthPlan(e.target.value)} rows={3} maxLength={2000} disabled={submitting} />
            </div>
          </section>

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
            <span className={`${styles.pendingBadge} ${statusBadgeTone}`}>
              {reviewStatusLabel}
            </span>

            {verification?.status === 'rejected' && verification.reason && (
              <div className="p-3 rounded-control bg-[var(--surface-message-error)] border border-status-error/40 text-sm text-[var(--color-message-text)] leading-relaxed">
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

          {/* Startup Summary Card */}
          <div className={styles.enterpriseCard}>
            <div className={styles.enterpriseHeader}>
              <span>Startup summary</span>
              <span>{currentCompany || 'Not set'}</span>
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
                <span className={styles.factLabel}>Location</span>
                <span className={styles.factValue}>{currentLocation || '-'}</span>
              </div>
              <div className={styles.factCell}>
                <span className={styles.factLabel}>Customers</span>
                <span className={styles.factValue}>{customerCount || '0'}</span>
              </div>
            </div>
          </div>

          <ProfileSidebarGuides
            role="founder"
            completion={computeProfileCompletion({
              role: 'founder',
              startup,
              productLink: productLink,
            })}
          />
        </div>
      </div>
    </div>
  );
}
