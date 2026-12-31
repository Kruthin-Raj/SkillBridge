import { Link } from 'react-router-dom';
import { usePremiumConfig } from '../hooks/usePremiumConfig';

/**
 * React page component for Privacy Policy view.
 * @author = kruthinraj
 * @date = 2026-10-15
 */

export default function PrivacyPolicy() {
  const { enabled: premium } = usePremiumConfig();
  const HIGHLIGHTS = [
    {
      title: 'Verified Campus Perimeter',
      desc: 'All marketplace activity is restricted to authenticated college students. Your profile is never indexed for external web crawlers or public ad networks.',
      color: 'border-l-cw-accent',
    },
    {
      title: 'Zero Data Commercialization',
      desc: 'We do not sell, rent, or monetize student data, resumes, or contact details to third-party advertisers, recruiters, or data brokers.',
      color: 'border-l-freelance',
    },
    {
      title: 'Enterprise Encryption & RLS',
      desc: 'Passwords are irreversibly salted and hashed with bcrypt. All database tables utilize Row-Level Security (RLS) and encrypted SSL/TLS data transit.',
      color: 'border-l-indigo-500',
    },
    {
      title: 'Full Student Ownership',
      desc: 'You have full autonomy over your skills, listings, and profile data. You may request complete account and data removal at any time.',
      color: 'border-l-amber-500',
    },
  ];

  const SECTIONS = [
    {
      id: 'collection',
      title: '1. Information We Collect',
      content: [
        'When you register and interact with SkillBridge, we collect the minimum necessary data to provide a trusted campus marketplace:',
        '• Institutional Identity: College email address (used for OTP verification and campus domain scoping), student roll number, and full name.',
        '• Profile & Skill Attributes: Biography, avatar image, skills you offer to teach or freelance, skills you want to learn, and peer trust ratings.',
        '• Marketplace Interactions: Tasks posted (freelance, exchange, team finder), proposed bids, team member applications, and workspace status updates.',
        '• Communications: In-app workspace messages sent within active gigs, as well as support inquiries and dispute reports submitted to the campus moderation desk.',
        '• Technical & Session Preferences: JSON Web Tokens (JWT) stored in your local browser storage for authentication, and your selected visual theme preference (dark/light mode). We do not use third-party tracking cookies or advertising pixels.',
      ],
    },
    {
      id: 'usage',
      title: '2. How We Use Your Information',
      content: [
        'Your information is strictly utilized to operate the campus platform:',
        '• Verifying that every user is an actively enrolled student belonging to an authorized collegiate institution.',
        '• Powering smart typo-tolerant search and matching algorithms to connect you with peers for tasks, tutoring, and hackathon teams.',
        '• Streaming real-time notification alerts (via Server-Sent Events) regarding bids, proposals, and application status changes.',
        '• Phone Notifications: If you turn them on, we store an address that your browser creates for this. Messages are encrypted and travel through the notification service of your browser (Google, Apple, Mozilla or Microsoft). Signing out or turning them off ends it.',
        '• Profile Visits: We remember which classmate opened a profile, so that the owner can be told how many did. We never show who it was.',
        '• Preventing academic fraud, spam, harassment, and enforcing campus community guidelines through our student moderation desk.',
      ],
    },
    {
      id: 'sharing',
      title: '3. Data Sharing & Privacy Scoping',
      content: [
        'SkillBridge is built on strict data minimization and campus isolation:',
        '• Campus Scoping: Your public profile, offered skills, and active listings are visible only to signed-in students of your own college, the students you already work with, and our moderation team. Visitors see example posts only.',
        '• Several Campuses: Where one college email domain covers more than one campus, students choose their campus and only see that campus. The choice is made by the student, and our team can correct it.',
        '• Private Credentials: Your hashed password, student roll number, and administrative audit logs are never displayed publicly to other students.',
        '• Project Workspaces: When a freelance bid or skill swap is mutually accepted, direct workspace messaging is enabled strictly between the participating students.',
        '• No Third-Party Selling: We never sell or license student data to external marketers, analytics companies, or ad platforms.',
      ],
    },
    {
      id: 'payments',
      title: '4. Payments',
      content: [
        'Students pay each other directly, outside SkillBridge:',
        '• Direct UPI: If you add a UPI ID for direct payments, we store it and show it only to the person who has to pay you. To draw its QR code, the UPI ID and your name are sent to an outside image service (goqr.me).',
        ...(premium ? ['• Boost, Urgent and Premium: We send Cashfree Payments your mobile number, the amount and a customer number. You enter card, UPI or bank details on Cashfree’s own page and we never see them. We keep what you bought, the amount and the date, also after your account is deleted, because they are records of money.'] : []),
      ],
    },
    {
      id: 'retention',
      title: '5. Data Retention & Your Rights',
      content: [
        'You retain full control over your academic digital presence:',
        '• Editing & Updates: You can update your bio, offered skills, wanted skills, and avatar at any time directly through your Profile page.',
        '• Listing Management: You can close or delete any listings you created from your dashboard or listing page.',
        '• Account & Data Deletion: If you graduate, transfer, or wish to delete your SkillBridge account, you can submit an account removal request via our Support Desk. Your personal information, listings, and messages will be permanently purged from active databases.',
      ],
    },
    {
      id: 'security',
      title: '6. Security Architecture',
      content: [
        'We enforce multi-layered engineering safeguards to protect student data:',
        '• Transport Encryption: All network traffic between your device and our servers is encrypted in transit using industry-standard HTTPS/TLS protocols.',
        '• Database Row Level Security (RLS): Supabase PostgreSQL database tables are locked with Row-Level Security, preventing unauthorized or direct database access.',
        '• Credential Protection: Passwords are protected using salted bcrypt hashes, and session authentication utilizes time-limited cryptographic JWT tokens.',
      ],
    },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-10 animate-fade-in pb-12">
      <header>
        <h1 className="text-4xl font-extrabold sm:text-5xl">Privacy</h1>
        <p className="mt-3 max-w-2xl text-cw-text-2">What we keep about you, who can see it and what you can do about it. Last updated December 2026.</p>
      </header>

      {/* Core Privacy Highlights */}
      <div className="grid gap-4 sm:grid-cols-2">
        {HIGHLIGHTS.map((item) => (
          <div
            key={item.title}
            className={`card border-l-4 ${item.color} p-5 hover:shadow-md transition-shadow`}
          >
            <div className="flex items-start gap-3.5">
              <div>
                <h2 className="text-base font-bold text-cw-text-1">{item.title}</h2>
                <p className="mt-1 text-xs sm:text-sm text-cw-text-2 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Detailed Policy Sections */}
      <div className="space-y-8">
        {SECTIONS.map((section) => (
          <div key={section.id} className="card p-6 sm:p-8 space-y-4">
            <h2 className="text-xl font-bold text-cw-text-1 border-b border-cw-border pb-3">
              {section.title}
            </h2>
            <div className="space-y-2.5 text-sm text-cw-text-2 leading-relaxed">
              {section.content.map((paragraph, idx) => (
                <p
                  key={idx}
                  className={paragraph.startsWith('•') ? 'pl-4 text-cw-text-1 font-normal' : ''}
                >
                  {paragraph}
                </p>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Support / Contact CTA */}
      <div className="card bg-cw-bg-alt/70 border-cw-border p-6 sm:p-8 text-center space-y-3">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-cw-accent/10 text-cw-accent">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M18.364 5.636l-3.536 3.536m0 0A9 9 0 013 12a9 9 0 0115.364-6.364zm-3.536 3.536L12 12m0 0l-3.536 3.536M12 12l3.536 3.536M12 12L8.464 8.464" />
          </svg>
        </div>
        <h2 className="text-lg font-bold text-cw-text-1">Questions or Data Privacy Inquiries?</h2>
        <p className="text-xs sm:text-sm text-cw-text-2 max-w-lg mx-auto">
          Need clarification on how your student data is protected or want to request account deletion? Our campus support team is here to assist.
        </p>
        <div className="pt-2">
          <Link to="/support" className="btn-primary text-sm px-6 py-2">
            Open Support Desk
          </Link>
        </div>
      </div>
    </div>
  );
}
