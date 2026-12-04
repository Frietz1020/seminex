import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { BrandMark } from '../../components/shell/BrandMark';
import { Icon } from '../../components/ui/Icon';
import type { IconName } from '../../components/ui/icons';
import { cx } from '../../components/ui/cx';

export type PolicyKind = 'terms' | 'privacy' | 'security';

export const CCS_SUPPORT_EMAIL = 'ccs@gordoncollege.edu.ph';
export const CCS_SUPPORT_MAILTO = `mailto:${CCS_SUPPORT_EMAIL}`;
export const CCS_INSTITUTIONAL_ADDRESS =
  'College of Computer Studies, Gordon College, Olongapo City Sports Complex, East Tapinac, Olongapo City, Zambales 2200, Philippines';

interface PolicySection {
  id: string;
  title: string;
  summary: string;
  points: readonly string[];
}

interface PolicyCompanion {
  to: string;
  label: string;
  summary: string;
}

interface PolicyDocument {
  title: string;
  pageTitle: string;
  lead: string;
  icon: IconName;
  appliesTo: string;
  companions: readonly PolicyCompanion[];
  sections: readonly PolicySection[];
}

const DOCUMENTS: Record<PolicyKind, PolicyDocument> = {
  terms: {
    title: 'Terms of Use',
    pageTitle: 'Terms of Use - Seminex',
    lead: 'Clear expectations for students, organization officers, and faculty advisers using Seminex for CCS Gordon College seminars.',
    icon: 'description',
    appliesTo: 'Participants, Student Organizations, and Faculty Advisers',
    companions: [
      {
        to: '/privacy',
        label: 'Privacy Policy',
        summary: 'See what personal information Seminex collects, how it is stored, and how to request deletion.',
      },
      {
        to: '/security',
        label: 'Security Policy',
        summary: 'Learn how accounts, QR tickets, role permissions, and shared-device sign-out work.',
      },
    ],
    sections: [
      {
        id: 'purpose',
        title: 'Purpose and eligibility',
        summary:
          'Seminex is the seminar management portal for the College of Computer Studies at Gordon College. Use it to discover scheduled seminars, reserve seats, track attendance, submit evaluations, and download issued certificates.',
        points: [
          'Student accounts are intended for enrolled Gordon College students using their institutional identity.',
          'Organization workspaces are restricted to recognized student organization officers approved by a faculty adviser.',
          'Adviser tools are restricted to authorized CCS faculty members managing organization rosters and oversight.',
        ],
      },
      {
        id: 'accounts',
        title: 'Account accuracy and portal roles',
        summary:
          'Accurate profile information ensures your seminar records and issued certificates carry the right name, student number, program, year level, and block.',
        points: [
          'Keep your personal details up to date in Profile before attending seminars or requesting certificates.',
          'Use only the portal features granted to your current account and role.',
          'Do not impersonate another student, officer, or faculty member or submit false organization access requests.',
        ],
      },
      {
        id: 'attendance',
        title: 'Registration, tickets, and attendance',
        summary:
          'Seminar seats are limited and attendance records directly determine certificate eligibility.',
        points: [
          'Reserve seats only for seminars you intend to attend, and cancel early in My seminars if your plans change so another student can take the slot.',
          'Present your own QR ticket for both Time-In and Time-Out scans at in-person venues.',
          'For webinars, upload genuine Time-In and Time-Out proof that accurately reflects your participation.',
        ],
      },
      {
        id: 'evaluations',
        title: 'Evaluations and certificates',
        summary:
          'Certificates recognize verified participation and constructive post-seminar feedback.',
        points: [
          'Certificate readiness requires a validated Time-Out, meeting that seminar’s configured attendance requirement, and submitting the evaluation form.',
          'Submit honest, respectful feedback in seminar evaluations to help student organizations improve future sessions.',
          'Issued certificates are delivered in-app through History and should not be altered or misrepresented.',
        ],
      },
      {
        id: 'stewardship',
        title: 'Organizer and adviser stewardship',
        summary:
          'Officers and advisers are responsible for running fair, transparent seminar operations.',
        points: [
          'Publish accurate schedules, venues, capacities, and attendance requirements before opening registration.',
          'Review attendance scans, webinar proofs, and officer access requests fairly and promptly.',
          'Report suspected misuse of Seminex or seminar records to the College of Computer Studies.',
        ],
      },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    pageTitle: 'Privacy Policy - Seminex',
    lead: 'How Seminex collects, stores, uses, and protects your academic and seminar participation records for the College of Computer Studies at Gordon College.',
    icon: 'lock',
    appliesTo: 'Participants, Student Organizations, and Faculty Advisers',
    companions: [
      {
        to: '/terms',
        label: 'Terms of Use',
        summary: 'Review guidelines for registration, attendance eligibility, evaluations, and portal conduct.',
      },
      {
        to: '/security',
        label: 'Security Policy',
        summary: 'Learn how accounts, QR tickets, role permissions, and shared-device sign-out work.',
      },
    ],
    sections: [
      {
        id: 'data-collected',
        title: 'Personal information we collect',
        summary:
          'Seminex collects only the academic and participation details needed to register you for seminars, verify attendance, and issue certificates.',
        points: [
          'Account and profile information: student number, full name, institutional email address, academic program, year level, block, and optional profile avatar.',
          'Seminar participation records: seminar registrations, Time-In and Time-Out attendance timestamps, and webinar proof images uploaded for online sessions.',
          'Feedback and credentials: anonymous seminar evaluation responses and issued seminar certificates tied to your verified attendance.',
        ],
      },
      {
        id: 'processors',
        title: 'Service providers and data sharing',
        summary:
          'Seminex relies on vetted infrastructure providers to operate the portal and does not sell or share student information for advertising.',
        points: [
          'Supabase provides authentication, database storage, and file storage for profile avatars, webinar proof uploads, and seminar assets.',
          'Vercel hosts and delivers the Seminex web application.',
          'Authorized organization officers and faculty advisers can view roster and attendance records only for seminars within their assigned organization.',
        ],
      },
      {
        id: 'retention',
        title: 'Data retention schedule',
        summary:
          'Seminar participation and certificate records are maintained to support academic verification and institutional reporting.',
        points: [
          'Academic seminar registrations, attendance logs, and issued certificate records are retained by the College of Computer Studies for institutional verification.',
          'Webinar proof uploads are kept as part of the attendance verification audit trail for the corresponding seminar.',
          'Read-only offline caches stored on your browser are cleared automatically when you sign out of Seminex.',
        ],
      },
      {
        id: 'browser-storage',
        title: 'Browser storage and cookies',
        summary:
          'Seminex uses browser storage strictly to keep your portal session working and to let you view tickets when campus connectivity is limited.',
        points: [
          'Session authentication state and read-only offline caches (tickets, seminar summaries, profile details, and evaluation drafts) are stored in browser localStorage and CacheStorage.',
          'Seminex does not place third-party advertising cookies, behavioral analytics trackers, or cross-site tracking scripts.',
        ],
      },
      {
        id: 'rights',
        title: 'Your data rights',
        summary:
          'Under the Philippine Data Privacy Act of 2012 (Republic Act No. 10173), you have rights over your personal information processed in Seminex.',
        points: [
          'Access: view your profile details, seminar registrations, attendance status, and issued certificates directly inside the portal.',
          'Correction: update your editable name, academic program, year level, block, and avatar from your Profile page.',
          'Deletion and export: request account removal, record correction for locked fields, or a copy of your data by emailing ccs@gordoncollege.edu.ph from your institutional account.',
        ],
      },
      {
        id: 'breach-notification',
        title: 'Data breach notification procedure',
        summary:
          'The College of Computer Studies treats unauthorized access or disclosure of student records as a high-priority incident.',
        points: [
          'If a security incident compromises personal data in Seminex, CCS will investigate the scope immediately, revoke affected sessions or credentials, and secure the affected systems.',
          'Affected users and Gordon College administration will be notified through official institutional channels with clear guidance on protective actions.',
          'Incidents meeting statutory thresholds will be reported in accordance with Republic Act No. 10173 and National Privacy Commission rules.',
        ],
      },
    ],
  },
  security: {
    title: 'Security Policy',
    pageTitle: 'Security Policy - Seminex',
    lead: 'How Seminex protects student accounts, attendance tickets, and role boundaries, and what you should do to keep your account safe.',
    icon: 'verified_user',
    appliesTo: 'All Seminex portal accounts and shared campus devices',
    companions: [
      {
        to: '/terms',
        label: 'Terms of Use',
        summary: 'Review guidelines for registration, attendance eligibility, evaluations, and portal conduct.',
      },
      {
        to: '/privacy',
        label: 'Privacy Policy',
        summary: 'See what personal information Seminex collects, how it is stored, and how to request deletion.',
      },
    ],
    sections: [
      {
        id: 'credentials',
        title: 'Account and password protection',
        summary:
          'Your Seminex account is tied to your academic seminar history and issued certificates.',
        points: [
          'Keep your password private and never share your sign-in credentials or email verification codes with anyone.',
          'Choose a strong password that you do not reuse across unrelated websites.',
          'Sign out immediately when finishing a session on a shared campus, library, or computer-lab device.',
        ],
      },
      {
        id: 'tickets',
        title: 'QR ticket and attendance integrity',
        summary:
          'Attendance QR tickets are personal to your registration and verified against server time.',
        points: [
          'Do not share screenshots or PDFs of your seminar QR ticket for another person to scan on your behalf.',
          'Only allow authorized event organizers to scan your ticket during official Time-In and Time-Out windows.',
          'If you suspect someone scanned or accessed your ticket without permission, notify the seminar organizer or CCS immediately.',
        ],
      },
      {
        id: 'roles',
        title: 'Role-based access and data boundaries',
        summary:
          'Seminex enforces strict separation between Participant, Organization, and Faculty Adviser workspaces.',
        points: [
          'Participants can view only their own registrations, tickets, attendance records, evaluations, and certificates.',
          'Organization officers can manage only seminars, rosters, and attendance belonging to their approved organization.',
          'Officer access requires explicit Faculty Adviser approval, and administrative changes are recorded in the audit log.',
        ],
      },
      {
        id: 'offline',
        title: 'Offline caching and shared devices',
        summary:
          'Seminex saves read-only copies of your seminars, tickets, profile, and evaluation drafts on your device so you can view tickets even without internet.',
        points: [
          'Signing out clears locally cached tickets, seminar records, and evaluation drafts from that browser.',
          'Avoid staying signed in on public or borrowed devices where another user could view cached ticket details.',
          'Actions that modify records (such as registration, attendance scanning, and proof review) always require a live connection.',
        ],
      },
      {
        id: 'reporting',
        title: 'Reporting security or data concerns',
        summary:
          'Prompt reporting helps the College of Computer Studies investigate and resolve account issues quickly.',
        points: [
          'Report suspected unauthorized account access, tampered attendance records, or data misuse to the College of Computer Studies.',
          'Organization officers should also notify their assigned Faculty Adviser if an officer account is compromised or no longer active.',
        ],
      },
    ],
  },
};

export function PolicyPage({ kind }: { kind: PolicyKind }) {
  const doc = DOCUMENTS[kind];

  useEffect(() => {
    document.title = doc.pageTitle;
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [doc.pageTitle]);

  return (
    <div className="min-h-dvh bg-surface-container-low font-body-base text-on-surface antialiased">
      <header className="sticky top-0 z-40 border-b border-border-subtle bg-surface-card/95 backdrop-blur-md">
        <div className="flex min-h-16 w-full items-center justify-between gap-space-md px-gutter md:px-margin">
          <Link to="/" className="flex min-h-11 items-center gap-space-sm rounded-lg">
            <BrandMark size={34} />
            <span className="font-title-md text-title-md text-primary">Seminex</span>
          </Link>

          <nav aria-label="Policy documents" className="flex flex-wrap items-center gap-1 sm:gap-2">
            <Link
              to="/terms"
              aria-current={kind === 'terms' ? 'page' : undefined}
              className={cx(
                'inline-flex min-h-11 items-center rounded-lg px-3 font-body-sm-medium text-body-sm-medium transition-colors',
                kind === 'terms'
                  ? 'bg-maroon-container text-primary'
                  : 'text-text-secondary hover:bg-surface-container hover:text-on-surface',
              )}
            >
              Terms of Use
            </Link>
            <Link
              to="/privacy"
              aria-current={kind === 'privacy' ? 'page' : undefined}
              className={cx(
                'inline-flex min-h-11 items-center rounded-lg px-3 font-body-sm-medium text-body-sm-medium transition-colors',
                kind === 'privacy'
                  ? 'bg-maroon-container text-primary'
                  : 'text-text-secondary hover:bg-surface-container hover:text-on-surface',
              )}
            >
              Privacy Policy
            </Link>
            <Link
              to="/security"
              aria-current={kind === 'security' ? 'page' : undefined}
              className={cx(
                'inline-flex min-h-11 items-center rounded-lg px-3 font-body-sm-medium text-body-sm-medium transition-colors',
                kind === 'security'
                  ? 'bg-maroon-container text-primary'
                  : 'text-text-secondary hover:bg-surface-container hover:text-on-surface',
              )}
            >
              Security Policy
            </Link>
          </nav>

          <Link
            to="/"
            className="hidden min-h-11 items-center gap-1.5 rounded-lg px-3 font-body-sm-medium text-body-sm-medium text-text-secondary transition-colors hover:bg-surface-container hover:text-primary sm:inline-flex"
          >
            <Icon name="arrow_back" size={18} />
            <span>Portals</span>
          </Link>
        </div>
      </header>

      <section className="bg-primary-container text-on-primary">
        <div className="w-full px-gutter py-12 md:px-margin md:py-16">
          <Link
            to="/"
            className="mb-space-md inline-flex min-h-11 items-center gap-1.5 font-body-sm-medium text-body-sm-medium text-on-primary/80 transition-colors hover:text-on-primary sm:hidden"
          >
            <Icon name="arrow_back" size={18} />
            <span>Back to portals</span>
          </Link>

          <div className="flex items-center gap-space-md">
            <span
              aria-hidden="true"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-on-primary/12 text-on-primary"
            >
              <Icon name={doc.icon} size={24} />
            </span>
            <h1 className="font-headline-xl text-headline-xl-mobile text-on-primary md:text-headline-xl">
              {doc.title}
            </h1>
          </div>

          <p className="mt-space-md max-w-2xl font-body-lg text-body-lg leading-relaxed text-on-primary/85">
            {doc.lead}
          </p>

          <div className="mt-space-lg flex flex-wrap items-center gap-x-space-xl gap-y-2 border-t border-on-primary/15 pt-space-md font-body-sm text-body-sm text-on-primary/75">
            <span>Applies to: {doc.appliesTo}</span>
            <span>College of Computer Studies, Gordon College</span>
          </div>
        </div>
      </section>

      <main className="w-full px-gutter py-10 md:px-margin md:py-14">
        <div className="grid grid-cols-1 items-start gap-space-xl lg:grid-cols-[240px_minmax(0,1fr)]">
          <aside aria-label="On this page" className="hidden lg:sticky lg:top-24 lg:block">
            <p className="font-body-sm-medium text-body-sm-medium text-on-surface">On this page</p>
            <ol className="mt-space-sm flex flex-col gap-1 border-l border-border-subtle pl-3">
              {doc.sections.map((section, index) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className="flex min-h-10 items-center gap-2 rounded-md px-2 py-1.5 font-body-sm text-body-sm text-text-secondary transition-colors hover:bg-surface-container hover:text-primary"
                  >
                    <span className="tabular-nums text-text-subtle">{index + 1}.</span>
                    <span>{section.title}</span>
                  </a>
                </li>
              ))}
            </ol>
          </aside>

          <article className="flex w-full flex-col gap-space-lg">
            <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-card">
              {doc.sections.map((section, index) => (
                <section
                  key={section.id}
                  id={section.id}
                  aria-labelledby={`${section.id}-heading`}
                  className="scroll-mt-24 p-space-lg md:p-space-xl"
                >
                  <div className="flex items-baseline gap-3">
                    <span className="font-title-md text-title-md tabular-nums text-primary">
                      {index + 1}.
                    </span>
                    <h2
                      id={`${section.id}-heading`}
                      className="font-headline-sm text-headline-sm text-on-surface"
                    >
                      {section.title}
                    </h2>
                  </div>

                  <p className="mt-space-sm font-body-base text-body-base leading-relaxed text-on-surface-variant">
                    {section.summary}
                  </p>

                  <ul className="mt-space-md flex flex-col gap-2.5">
                    {section.points.map((point) => (
                      <li
                        key={point}
                        className="flex items-start gap-2.5 font-body-sm text-body-sm leading-relaxed text-text-secondary"
                      >
                        <Icon name="check_circle" size={18} className="mt-0.5 text-primary" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>

            <section
              aria-labelledby="legal-contact-heading"
              className="rounded-xl border border-border-subtle bg-surface-card p-space-lg md:p-space-xl"
            >
              <h2 id="legal-contact-heading" className="font-headline-sm text-headline-sm text-on-surface">
                Contact and institutional office
              </h2>
              <p className="mt-space-xs font-body-sm text-body-sm leading-relaxed text-text-secondary">
                For policy questions, privacy requests, account deletion, or security reports, contact the College of
                Computer Studies:
              </p>
              <dl className="mt-space-md grid grid-cols-1 gap-space-md sm:grid-cols-2">
                <div className="rounded-lg bg-surface-container-low p-space-md">
                  <dt className="font-caption text-caption font-semibold text-text-subtle">Official email</dt>
                  <dd className="mt-1">
                    <a
                      href={CCS_SUPPORT_MAILTO}
                      className="inline-flex min-h-11 items-center font-body-sm-medium text-body-sm-medium text-primary underline underline-offset-2 hover:text-maroon-dark"
                    >
                      {CCS_SUPPORT_EMAIL}
                    </a>
                  </dd>
                </div>
                <div className="rounded-lg bg-surface-container-low p-space-md">
                  <dt className="font-caption text-caption font-semibold text-text-subtle">Institutional address</dt>
                  <dd className="mt-1 font-body-sm text-body-sm leading-relaxed text-on-surface">
                    {CCS_INSTITUTIONAL_ADDRESS}
                  </dd>
                </div>
              </dl>
            </section>

            <div className="grid grid-cols-1 gap-space-md md:grid-cols-2">
              {doc.companions.map((companion) => (
                <div
                  key={companion.to}
                  className="flex flex-col justify-between gap-space-md rounded-xl border border-border-subtle bg-surface-card p-space-lg transition-[border-color,box-shadow,transform] duration-150 ease-out motion-safe:hover:-translate-y-0.5 hover:border-outline-variant hover:shadow-card"
                >
                  <div className="flex flex-col gap-1">
                    <span className="font-title-md text-title-md text-on-surface">
                      Also read: {companion.label}
                    </span>
                    <span className="font-body-sm text-body-sm text-text-secondary">
                      {companion.summary}
                    </span>
                  </div>
                  <Link
                    to={companion.to}
                    className="inline-flex min-h-11 w-fit shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary-container px-5 font-body-sm-medium text-body-sm-medium text-on-primary transition-colors hover:bg-maroon-dark"
                  >
                    <span>{companion.label}</span>
                    <Icon name="arrow_forward" size={18} />
                  </Link>
                </div>
              ))}
            </div>
          </article>
        </div>
      </main>
    </div>
  );
}

export function TermsOfUsePage() {
  return <PolicyPage kind="terms" />;
}

export function PrivacyPolicyPage() {
  return <PolicyPage kind="privacy" />;
}

export function SecurityPolicyPage() {
  return <PolicyPage kind="security" />;
}
