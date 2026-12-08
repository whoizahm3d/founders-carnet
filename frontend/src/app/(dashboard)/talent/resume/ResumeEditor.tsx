'use client';

import React, { useState } from 'react';
import { Button, Dialog, Input, Textarea } from '@/components/ui';
import type {
  ResumeDraft,
  ResumeEducationItem,
  ResumeExperienceItem,
  ResumeProjectItem,
} from '@/types/talent';
import styles from './TalentResume.module.css';

interface ResumeEditorProps {
  draft: ResumeDraft;
  onChange: (next: ResumeDraft) => void;
  onReset: () => void;
  savedOnDevice: boolean;
  announcement: string;
}

function moveItem<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (target < 0 || target >= items.length) return items;
  const copy = [...items];
  const [moved] = copy.splice(index, 1);
  copy.splice(target, 0, moved);
  return copy;
}

export function ResumeEditor({
  draft,
  onChange,
  onReset,
  savedOnDevice,
  announcement,
}: ResumeEditorProps) {
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const updateExperience = (
    index: number,
    updater: (item: ResumeExperienceItem) => ResumeExperienceItem
  ) => {
    onChange({
      ...draft,
      experience: draft.experience.map((item, i) => (i === index ? updater(item) : item)),
    });
  };

  const updateEducation = (
    index: number,
    updater: (item: ResumeEducationItem) => ResumeEducationItem
  ) => {
    onChange({
      ...draft,
      education: draft.education.map((item, i) => (i === index ? updater(item) : item)),
    });
  };

  const updateProject = (
    index: number,
    updater: (item: ResumeProjectItem) => ResumeProjectItem
  ) => {
    onChange({
      ...draft,
      projects: draft.projects.map((item, i) => (i === index ? updater(item) : item)),
    });
  };

  const skillsList = draft.skillsText
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <div className={styles.editorStack}>
      <div className={styles.editorCard}>
        <div className={styles.editorHeader}>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-ink">
              Your <span className="font-serif italic font-normal text-accent">resume</span>
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              {savedOnDevice ? 'Saved on this device' : 'Local draft ready'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setConfirmResetOpen(true)}
              className="min-h-[44px]"
            >
              Reset
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => window.print()}
              className="min-h-[44px]"
            >
              Download PDF
            </Button>
          </div>
        </div>

        <p className="text-xs text-text-secondary">
          Check the final PDF in a text viewer. A selectable text layer is what ATS software reads.
        </p>

        <div aria-live="polite" className={styles.srOnly}>
          {announcement}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            id="resume-name"
            label="Full name"
            value={draft.name}
            onChange={(e) => onChange({ ...draft, name: e.target.value })}
            hint="Example: Hamza Iqbal"
          />
          <Input
            id="resume-contact"
            label="Contact line"
            value={draft.contactLine}
            onChange={(e) => onChange({ ...draft, contactLine: e.target.value })}
            hint="Example: Lahore, Pakistan | +92 300 1234567 | hamza@example.com"
          />
        </div>

        <Textarea
          id="resume-summary"
          label="Summary"
          rows={3}
          value={draft.summary}
          onChange={(e) => onChange({ ...draft, summary: e.target.value })}
          hint="Example: Backend engineer with 3 years building Python and PostgreSQL APIs."
        />

        {/* Experience section */}
        <div className={styles.sectionBlock}>
          <div className={styles.sectionBlockHeader}>
            <h3 className="text-base font-bold text-ink">Experience</h3>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                onChange({
                  ...draft,
                  experience: [
                    ...draft.experience,
                    {
                      id: `exp-${Date.now()}-${draft.experience.length}`,
                      title: '',
                      company: '',
                      dates: '',
                      bullets: [''],
                    },
                  ],
                })
              }
              className="min-h-[44px]"
            >
              Add experience
            </Button>
          </div>

          {draft.experience.map((exp, expIdx) => (
            <div
              key={exp.id}
              data-testid={`exp-entry-${expIdx}`}
              className={styles.entryBox}
            >
              <div className={styles.entryControls}>
                <span className="font-mono text-xs text-text-secondary">
                  Role {expIdx + 1}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={expIdx === 0}
                    onClick={() =>
                      onChange({
                        ...draft,
                        experience: moveItem(draft.experience, expIdx, -1),
                      })
                    }
                    className="min-h-[44px]"
                  >
                    Move up
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={expIdx === draft.experience.length - 1}
                    onClick={() =>
                      onChange({
                        ...draft,
                        experience: moveItem(draft.experience, expIdx, 1),
                      })
                    }
                    className="min-h-[44px]"
                  >
                    Move down
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      onChange({
                        ...draft,
                        experience: draft.experience.filter((_, i) => i !== expIdx),
                      })
                    }
                    className="min-h-[44px]"
                  >
                    Remove experience
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input
                  id={`exp-title-${expIdx}`}
                  label="Role title"
                  value={exp.title}
                  onChange={(e) =>
                    updateExperience(expIdx, (cur) => ({ ...cur, title: e.target.value }))
                  }
                  hint="Example: Software Engineer"
                />
                <Input
                  id={`exp-company-${expIdx}`}
                  label="Company"
                  value={exp.company}
                  onChange={(e) =>
                    updateExperience(expIdx, (cur) => ({ ...cur, company: e.target.value }))
                  }
                  hint="Example: BazaarFlow, Lahore"
                />
                <Input
                  id={`exp-dates-${expIdx}`}
                  label="Dates"
                  value={exp.dates}
                  onChange={(e) =>
                    updateExperience(expIdx, (cur) => ({ ...cur, dates: e.target.value }))
                  }
                  hint="Example: Jan 2024 – Present"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-ink">Bullets</span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      updateExperience(expIdx, (cur) => ({
                        ...cur,
                        bullets: [...cur.bullets, ''],
                      }))
                    }
                    className="min-h-[44px]"
                  >
                    Add bullet
                  </Button>
                </div>
                {exp.bullets.map((bullet, bIdx) => (
                  <div key={bIdx} className={styles.bulletRow}>
                    <div className="flex-1 min-w-0">
                      <Input
                        id={`exp-${expIdx}-bullet-${bIdx}`}
                        label={`Bullet ${bIdx + 1}`}
                        value={bullet}
                        onChange={(e) =>
                          updateExperience(expIdx, (cur) => ({
                            ...cur,
                            bullets: cur.bullets.map((b, i) =>
                              i === bIdx ? e.target.value : b
                            ),
                          }))
                        }
                      />
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        updateExperience(expIdx, (cur) => ({
                          ...cur,
                          bullets: cur.bullets.filter((_, i) => i !== bIdx),
                        }))
                      }
                      className="min-h-[44px] mt-0 sm:mt-7"
                    >
                      Remove bullet
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Education section */}
        <div className={styles.sectionBlock}>
          <div className={styles.sectionBlockHeader}>
            <h3 className="text-base font-bold text-ink">Education</h3>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                onChange({
                  ...draft,
                  education: [
                    ...draft.education,
                    {
                      id: `edu-${Date.now()}-${draft.education.length}`,
                      degree: '',
                      institution: '',
                      dates: '',
                    },
                  ],
                })
              }
              className="min-h-[44px]"
            >
              Add education
            </Button>
          </div>

          {draft.education.map((edu, eduIdx) => (
            <div key={edu.id} className={styles.entryBox}>
              <div className={styles.entryControls}>
                <span className="font-mono text-xs text-text-secondary">
                  Education {eduIdx + 1}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={eduIdx === 0}
                    onClick={() =>
                      onChange({
                        ...draft,
                        education: moveItem(draft.education, eduIdx, -1),
                      })
                    }
                    className="min-h-[44px]"
                  >
                    Move up
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={eduIdx === draft.education.length - 1}
                    onClick={() =>
                      onChange({
                        ...draft,
                        education: moveItem(draft.education, eduIdx, 1),
                      })
                    }
                    className="min-h-[44px]"
                  >
                    Move down
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      onChange({
                        ...draft,
                        education: draft.education.filter((_, i) => i !== eduIdx),
                      })
                    }
                    className="min-h-[44px]"
                  >
                    Remove education
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input
                  id={`edu-degree-${eduIdx}`}
                  label="Degree"
                  value={edu.degree}
                  onChange={(e) =>
                    updateEducation(eduIdx, (cur) => ({ ...cur, degree: e.target.value }))
                  }
                  hint="Example: BS Computer Science"
                />
                <Input
                  id={`edu-inst-${eduIdx}`}
                  label="Institution"
                  value={edu.institution}
                  onChange={(e) =>
                    updateEducation(eduIdx, (cur) => ({
                      ...cur,
                      institution: e.target.value,
                    }))
                  }
                  hint="Example: FAST NUCES Lahore"
                />
                <Input
                  id={`edu-dates-${eduIdx}`}
                  label="Dates"
                  value={edu.dates}
                  onChange={(e) =>
                    updateEducation(eduIdx, (cur) => ({ ...cur, dates: e.target.value }))
                  }
                  hint="Example: 2020 – 2024"
                />
              </div>
            </div>
          ))}
        </div>

        {/* Skills */}
        <Input
          id="resume-skills"
          label="Skills (comma-separated)"
          value={draft.skillsText}
          onChange={(e) => onChange({ ...draft, skillsText: e.target.value })}
          hint="Example: Python, FastAPI, PostgreSQL, TypeScript, Next.js"
        />

        {/* Projects (optional) */}
        <div className={styles.sectionBlock}>
          <div className={styles.sectionBlockHeader}>
            <h3 className="text-base font-bold text-ink">Projects (optional)</h3>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                onChange({
                  ...draft,
                  projects: [
                    ...draft.projects,
                    {
                      id: `proj-${Date.now()}-${draft.projects.length}`,
                      name: '',
                      details: '',
                    },
                  ],
                })
              }
              className="min-h-[44px]"
            >
              Add project
            </Button>
          </div>

          {draft.projects.map((proj, pIdx) => (
            <div key={proj.id} className={styles.entryBox}>
              <div className={styles.entryControls}>
                <span className="font-mono text-xs text-text-secondary">
                  Project {pIdx + 1}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    onChange({
                      ...draft,
                      projects: draft.projects.filter((_, i) => i !== pIdx),
                    })
                  }
                  className="min-h-[44px]"
                >
                  Remove project
                </Button>
              </div>
              <Input
                id={`proj-name-${pIdx}`}
                label="Project name"
                value={proj.name}
                onChange={(e) =>
                  updateProject(pIdx, (cur) => ({ ...cur, name: e.target.value }))
                }
              />
              <Textarea
                id={`proj-details-${pIdx}`}
                label="Details"
                rows={2}
                value={proj.details}
                onChange={(e) =>
                  updateProject(pIdx, (cur) => ({ ...cur, details: e.target.value }))
                }
              />
            </div>
          ))}
        </div>
      </div>

      {/* Live ATS-safe single-column preview (this exact section prints) */}
      <section
        aria-label="Resume live preview"
        data-testid="resume-live-preview"
        className={styles.previewSheet}
      >
        <div className={styles.previewHeader}>
          <h3 className={styles.previewName}>{draft.name.trim() || 'Your Name'}</h3>
          {draft.contactLine.trim() && (
            <p className={styles.previewContact}>{draft.contactLine.trim()}</p>
          )}
        </div>

        {draft.summary.trim() && (
          <div className={styles.previewSection}>
            <h4 className={styles.previewHeading}>Summary</h4>
            <p className={styles.previewBody}>{draft.summary.trim()}</p>
          </div>
        )}

        {draft.experience.length > 0 && (
          <div className={styles.previewSection}>
            <h4 className={styles.previewHeading}>Experience</h4>
            {draft.experience.map((exp) => (
              <div key={exp.id} className={styles.previewEntry}>
                <div className={styles.previewEntryTop}>
                  <strong>
                    {[exp.title.trim(), exp.company.trim()].filter(Boolean).join(' — ') ||
                      'Role'}
                  </strong>
                  {exp.dates.trim() && <span>{exp.dates.trim()}</span>}
                </div>
                {exp.bullets.some((b) => b.trim()) && (
                  <ul className={styles.previewBullets}>
                    {exp.bullets
                      .map((b) => b.trim())
                      .filter(Boolean)
                      .map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}

        {draft.education.length > 0 && (
          <div className={styles.previewSection}>
            <h4 className={styles.previewHeading}>Education</h4>
            {draft.education.map((edu) => (
              <div key={edu.id} className={styles.previewEntry}>
                <div className={styles.previewEntryTop}>
                  <strong>
                    {[edu.degree.trim(), edu.institution.trim()]
                      .filter(Boolean)
                      .join(' — ') || 'Degree'}
                  </strong>
                  {edu.dates.trim() && <span>{edu.dates.trim()}</span>}
                </div>
              </div>
            ))}
          </div>
        )}

        {skillsList.length > 0 && (
          <div className={styles.previewSection}>
            <h4 className={styles.previewHeading}>Skills</h4>
            <p className={styles.previewBody}>{skillsList.join(', ')}</p>
          </div>
        )}

        {draft.projects.some((p) => p.name.trim() || p.details.trim()) && (
          <div className={styles.previewSection}>
            <h4 className={styles.previewHeading}>Projects</h4>
            {draft.projects
              .filter((p) => p.name.trim() || p.details.trim())
              .map((proj) => (
                <div key={proj.id} className={styles.previewEntry}>
                  {proj.name.trim() && <strong>{proj.name.trim()}</strong>}
                  {proj.details.trim() && (
                    <p className={styles.previewBody}>{proj.details.trim()}</p>
                  )}
                </div>
              ))}
          </div>
        )}
      </section>

      <Dialog
        open={confirmResetOpen}
        onOpenChange={setConfirmResetOpen}
        title="Reset resume draft?"
        description="This clears your local edits and restores the prefilled profile and resume data."
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setConfirmResetOpen(false)}
            className="min-h-[44px]"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={() => {
              onReset();
              setConfirmResetOpen(false);
            }}
            className="min-h-[44px]"
          >
            Confirm reset
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
