import { Link } from 'react-router-dom';
import { Mail, MapPin, Phone } from 'lucide-react';
import { usePaymentConfig } from '../hooks/usePaymentConfig';
import { BUSINESS, OPERATOR } from '../lib/business';
import { DEMO_POSTS } from '../lib/demoPosts';
import { formatINR } from '../lib/format';

/** Terms, prices, refunds, delivery and contact: the pages a payment company checks before it says yes. */

const UPDATED = 'Last updated 31 December 2026.';
const A = ({ to, children }) => <Link to={to} className="font-semibold text-cw-accent underline">{children}</Link>;

function Page({ title, intro, children }) {
  return (
    <article className="mx-auto max-w-3xl">
      <h1 className="text-4xl font-extrabold sm:text-5xl">{title}</h1>
      <p className="mt-4 text-lg text-cw-text-2">{intro}</p>
      <div className="mt-10 space-y-9">{children}</div>
    </article>
  );
}

function Part({ title, children }) {
  return (
    <section>
      <h2 className="text-xl font-bold">{title}</h2>
      <div className="mt-2 space-y-3 text-cw-text-2 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">{children}</div>
    </section>
  );
}

function ContactDetails() {
  const rows = [
    [Mail, 'Email', BUSINESS.email, `mailto:${BUSINESS.email}`],
    [Phone, 'Phone', BUSINESS.phone, `tel:${BUSINESS.phone.replace(/[^+\d]/g, '')}`],
    [MapPin, 'Address', BUSINESS.address, null],
  ].filter(([, , value]) => value);
  if (!rows.length) return null;
  return (
    <dl className="card divide-y divide-cw-border !p-0">
      {rows.map(([Icon, label, value, href]) => (
        <div key={label} className="flex items-start gap-3 p-4">
          <Icon className="mt-0.5 h-5 w-5 shrink-0 text-cw-accent" aria-hidden="true" />
          <div className="min-w-0">
            <dt className="text-sm text-cw-text-3">{label}</dt>
            <dd className="whitespace-pre-line break-words font-semibold text-cw-text-1">{href ? <a href={href} className="hover:underline">{value}</a> : value}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}

export function Contact() {
  return (
    <Page title="Contact us" intro={BUSINESS.name ? `SkillBridge is run by ${BUSINESS.name}.` : 'Questions, problems and complaints are all welcome.'}>
      <ContactDetails />
      <Part title="Already a member?">
        <p>A support ticket is the quickest way, because we can see the task you are writing about. For a payment problem, use “Report a problem” on the task itself so that the money stays held.</p>
        <Link to="/support" className="btn-primary">Open support</Link>
      </Part>
    </Page>
  );
}

export function Pricing() {
  const { enabled, fee_percent: fee } = usePaymentConfig();
  const examples = DEMO_POSTS.filter((p) => p.mode === 'freelance');
  const free = ['Joining and having a profile', 'Posting tasks and bidding on them', 'Skill swaps', 'Finding or building a team'];
  return (
    <Page title="Services and prices" intro="SkillBridge is where students of one college find each other for paid tasks, skill swaps and team projects. All prices are in Indian rupees.">
      <Part title="What SkillBridge costs">
        <dl className="card divide-y divide-cw-border !p-0 text-cw-text-1">
          {free.map((name) => <div key={name} className="flex justify-between gap-4 px-4 py-3"><dt>{name}</dt><dd className="font-bold">₹0</dd></div>)}
          {enabled && <div className="flex justify-between gap-4 px-4 py-3"><dt>Paying for a task online</dt><dd className="shrink-0 font-bold">{fee ? `${fee}% of the price` : '₹0'}</dd></div>}
        </dl>
        <p>The student who does the work gets the full price you agreed. {enabled && fee > 0 && `The ${fee}% is added for the payer and shown before they pay.`}</p>
      </Part>
      <Part title="What tasks cost">
        <p>Students set their own prices. The person with the task names a budget, others bid, and the accepted bid is the price. These are example tasks:</p>
        <ul className="card !list-none divide-y divide-cw-border !space-y-0 !p-0 text-cw-text-1">
          {examples.map((p) => <li key={p.id} className="flex justify-between gap-4 px-4 py-3"><span className="min-w-0">{p.title}</span><span className="font-bold tabular-nums">{formatINR(p.budget)}</span></li>)}
        </ul>
      </Part>
    </Page>
  );
}

export function Refunds() {
  const { max_hold_days: days } = usePaymentConfig();
  return (
    <Page title="Refunds and cancellations" intro={`What happens to your money when a task does not work out. ${UPDATED}`}>
      <Part title="Payments through SkillBridge">
        <p>Where online payment is offered, Cashfree Payments collects the money and holds it for the task. It goes to the student who did the work when the payer approves it, or on the date shown on the task if nobody reports a problem.</p>
      </Part>
      <Part title="When you get a refund">
        <ul>
          <li>The student doing the work can return the money at any time before it is released. You do not need to give a reason.</li>
          <li>If the work was not delivered, or is not what you agreed, choose “Report a problem” on the task before that date. The money stays held while our team reads the task and its chat, and we then refund it or release it.</li>
          <li>We aim to decide within 7 days. Cashfree can hold a payment for at most {days} days, and then pays the student who did the work.</li>
          <li>If a task is paid twice, or was already cancelled when the payment arrived, the extra payment goes back by itself.</li>
        </ul>
      </Part>
      <Part title="How much, and how fast">
        <p>A refund is the full amount you paid, including any online payment charge. It goes to the account or card you paid with, usually within 5 to 7 working days.</p>
      </Part>
      <Part title="When a refund is not possible">
        <ul>
          <li>You approved the work, or the date passed without a report. The money then belongs to the student who did the work.</li>
          <li>You paid the other student directly by UPI or in cash. SkillBridge never had that money and cannot return it, but you can still report the student.</li>
        </ul>
      </Part>
      <Part title="Cancelling a task">
        <p>You can close or delete a task for free until you accept a bid. After that, agree it with the other student first. If you already paid online, the money has to be returned or released before the task can be closed.</p>
        <p>Something unclear? <A to="/contact">Contact us</A>.</p>
      </Part>
    </Page>
  );
}

export function Delivery() {
  return (
    <Page title="Delivery" intro={`How finished work reaches you. ${UPDATED}`}>
      <Part title="Nothing is shipped">
        <p>SkillBridge offers services between students, such as design, coding, writing and tutoring. We do not sell or ship goods, so there are no delivery charges.</p>
      </Part>
      <Part title="How and when you get the work">
        <ul>
          <li>Files and links are shared in the task’s private chat. Lessons and help in person take place where the two students agree.</li>
          <li>Every task shows its deadline. The student who bids accepts that deadline.</li>
          <li>If the work is late or missing, write in the chat first. If that does not help, report a problem as described under <A to="/refunds">refunds</A>.</li>
        </ul>
      </Part>
    </Page>
  );
}

export function Terms() {
  return (
    <Page title="Terms and conditions" intro={`The rules for using SkillBridge, which is run by ${OPERATOR}. By creating an account you accept them. ${UPDATED}`}>
      <Part title="What SkillBridge is">
        <p>SkillBridge helps students of the same college find each other for paid tasks, skill swaps and teams. An accepted bid is an agreement between those two students. We are not a party to it and do not employ anyone.</p>
      </Part>
      <Part title="Your account">
        <ul>
          <li>You need your own email address from a college on our list, and one account per person.</li>
          <li>Keep your password to yourself. You are responsible for what happens in your account.</li>
          <li>If you are under 18, use SkillBridge only with a parent’s or guardian’s permission. Paying and being paid online is for people aged 18 or older.</li>
        </ul>
      </Part>
      <Part title="What is not allowed">
        <ul>
          <li>Doing someone’s exam, graded assignment or attendance for them, or asking for it.</li>
          <li>Anything illegal: drugs, weapons, fake documents, stolen or copied material, hacking, or the sale of accounts and personal data.</li>
          <li>Alcohol, tobacco, adult content, gambling, betting, crypto or investment trading, and pyramid schemes.</li>
          <li>Harassment, hate, threats and discrimination.</li>
          <li>Payments with no real task behind them, false reviews, and asking for money before a bid is accepted.</li>
        </ul>
      </Part>
      <Part title="Paying for a task">
        <ul>
          <li>The price is the accepted bid. Any charge for paying online is shown before you pay.</li>
          <li>Online payments are handled by Cashfree Payments under its own terms. SkillBridge does not see your card or bank login.</li>
          <li>Money paid online is held until the payer approves the work, or until the date shown on the task. <A to="/refunds">Refunds and cancellations</A> explains the rest.</li>
          <li>If you both report a different story, our team decides from the task and its chat. You accept that decision for the money that is held. It does not take away your legal rights.</li>
          <li>Money sent directly by UPI or in cash is between the two of you.</li>
          <li>You are responsible for any tax on what you earn.</li>
        </ul>
      </Part>
      <Part title="Your work and your posts">
        <p>What you post stays yours, and you let us show it on SkillBridge. Unless you agree otherwise in the chat, finished work belongs to the person who paid for it once the payment is released.</p>
      </Part>
      <Part title="When rules are broken">
        <p>We can remove posts, warn or block accounts, and hold a reported payment while we look into it. You can close your account whenever no payment is waiting, by sending a support ticket.</p>
      </Part>
      <Part title="What we can promise">
        <p>We check college email addresses, but we do not test anyone’s skills and cannot promise that a task will go well or that the site is always available. Nothing here limits rights you have under Indian law, which applies to these terms.</p>
      </Part>
      <Part title="Changes and questions">
        <p>If we change these terms in an important way, we announce it on the site first. Questions? <A to="/contact">Contact us</A>. How we treat your data is on the <A to="/privacy">privacy page</A>.</p>
      </Part>
    </Page>
  );
}
