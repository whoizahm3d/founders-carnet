import type { UserRole } from '@/types/auth';

export interface TourStep {
  id: string;
  target: string;
  title: string;
  description: string;
}

export const ROLE_TOURS: Record<UserRole, TourStep[]> = {
  founder: [
    {
      id: 'founder-welcome',
      target: 'dashboard-welcome',
      title: 'Welcome to your founder workspace',
      description:
        'This workspace helps you prepare your startup profile, practice pitches, and connect with vetted mentors, investors, and job seekers.',
    },
    {
      id: 'founder-profile',
      target: 'nav-founder-profile',
      title: 'Startup profile',
      description:
        'Build your startup profile first and submit it for review. Verification unlocks investor visibility and job posting.',
    },
    {
      id: 'founder-readiness',
      target: 'nav-founder-readiness',
      title: 'Readiness assessment',
      description:
        'Review your seven-dimension readiness score. It is a structured rubric guide to strengthen your startup, not a funding probability.',
    },
    {
      id: 'founder-pitch',
      target: 'nav-founder-pitch',
      title: 'Pitch practice',
      description:
        'Rehearse your pitch with simulated investor and advisor questions, then review structured feedback.',
    },
    {
      id: 'founder-matches',
      target: 'nav-founder-matches',
      title: 'Matches',
      description:
        'Browse mentor and talent recommendations ranked by profile similarity. Contact details stay hidden until both sides accept.',
    },
    {
      id: 'founder-jobs',
      target: 'nav-founder-jobs',
      title: 'Jobs',
      description:
        'Post open startup roles and internships, and review applicants once your startup is verified.',
    },
  ],
  talent: [
    {
      id: 'talent-welcome',
      target: 'dashboard-welcome',
      title: 'Welcome to your job seeker workspace',
      description:
        'Manage your profile, prepare your resume for startup roles, and track applications and introductions in one place.',
    },
    {
      id: 'talent-profile',
      target: 'nav-talent-profile',
      title: 'Job seeker profile',
      description:
        'Add your skills, experience, and resume processing consent so startups can understand your background.',
    },
    {
      id: 'talent-resume',
      target: 'nav-talent-resume',
      title: 'Resume optimizer',
      description:
        'Upload a PDF resume for ATS checks, role-tailored suggestions, and an editable plain-text resume builder.',
    },
    {
      id: 'talent-jobs',
      target: 'nav-talent-jobs',
      title: 'Startup jobs',
      description:
        'Browse open roles and internships at verified startups, save listings, apply, or withdraw an application.',
    },
    {
      id: 'talent-matches',
      target: 'nav-talent-matches',
      title: 'Matches',
      description:
        'See startups ranked by profile similarity. Contact details stay hidden until both sides accept an introduction.',
    },
  ],
  mentor: [
    {
      id: 'mentor-welcome',
      target: 'dashboard-welcome',
      title: 'Welcome to your mentor workspace',
      description:
        'Share your expertise with early-stage Pakistani startups and manage founder introduction requests.',
    },
    {
      id: 'mentor-profile',
      target: 'nav-mentor-profile',
      title: 'Mentor profile',
      description:
        'Set your mentoring topics, sectors, stages, and availability so relevant founders can find you.',
    },
    {
      id: 'mentor-verification',
      target: 'dashboard-verification',
      title: 'Profile verification',
      description:
        'Submit your profile for verification review so founders can see your verified status and send requests.',
    },
    {
      id: 'mentor-requests',
      target: 'nav-mentor-requests',
      title: 'Introduction requests',
      description:
        'Accept or decline founder introduction requests. Contact details appear only after both sides accept.',
    },
  ],
  investor: [
    {
      id: 'investor-welcome',
      target: 'dashboard-welcome',
      title: 'Welcome to your investor workspace',
      description:
        'Discover verified startups aligned with your thesis and manage founder introductions.',
    },
    {
      id: 'investor-profile',
      target: 'nav-investor-profile',
      title: 'Investor profile',
      description:
        'Set your target sectors, startup stages, and ticket range in PKR to guide startup recommendations.',
    },
    {
      id: 'investor-verification',
      target: 'dashboard-verification',
      title: 'Profile verification',
      description:
        'Submit your accreditation details for review to unlock full founder discovery and introduction requests.',
    },
    {
      id: 'investor-founders',
      target: 'nav-investor-founders',
      title: 'Startup founders',
      description:
        'Browse verified startups and request introductions with founders that fit your focus.',
    },
    {
      id: 'investor-requests',
      target: 'nav-investor-requests',
      title: 'Introduction requests',
      description:
        'Review inbound and outbound requests. Contact details appear only after both sides accept.',
    },
  ],
  admin: [
    {
      id: 'admin-welcome',
      target: 'dashboard-welcome',
      title: 'Welcome to the admin console',
      description:
        'Review verification queues, handle appeals, and monitor operational activity across the platform.',
    },
    {
      id: 'admin-review-queues',
      target: 'admin-review-queues',
      title: 'Review queues',
      description:
        'Approve or reject pending startup, mentor, and investor verification submissions with clear reasons.',
    },
    {
      id: 'admin-appeals',
      target: 'admin-appeals',
      title: 'Appeals',
      description:
        'Review and decide appeals from users whose automated or initial verification was rejected.',
    },
    {
      id: 'admin-platform-stats',
      target: 'admin-platform-stats',
      title: 'Platform stats',
      description:
        'Track recent determinations and overall verification counts across the workspace.',
    },
  ],
};
