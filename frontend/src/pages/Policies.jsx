import { Link } from 'react-router-dom';
import { Mail, MapPin, Phone } from 'lucide-react';
import { usePremiumConfig } from '../hooks/usePremiumConfig';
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
        <p>A support ticket is the quickest way, because we can see the task you are writing about.</p>
        <Link to="/support" className="btn-primary">Open support</Link>
      </Part>
    </Page>
  );
}

export function Pricing() {
  const { enabled, products } = usePremiumConfig();
  const examples = DEMO_POSTS.filter((p) => p.mode === 'freelance');
  const free = ['Joining and having a profile', 'Posting tasks and bidding on them', 'Quick Picks', 'Skill swaps', 'Finding or building a team', 'Phone notifications'];
  return (
    <Page title="Services and prices" intro="SkillBridge is where students of one college find each other for paid tasks, skill swaps and team projects. All prices are in Indian rupees.">
      <Part title="What SkillBridge costs">
        <dl className="card divide-y divide-cw-border !p-0 text-cw-text-1">
          {free.map((name) => <div key={name} className="flex justify-between gap-4 px-4 py-3"><dt>{name}</dt><dd className="font-bold">₹0</dd></div>)}
        </dl>
        <p>Students pay each other directly. The student who does the work gets the full price you agreed.</p>
      </Part>
      {enabled && (
        <Part title="Optional extras">
          <dl className="card divide-y divide-cw-border !p-0 text-cw-text-1">
            {[
              [`Boost: a post stays above others for ${products.boost.hours} hours`, products.boost.price],
              ['Urgent: a quick task moves to the top until its time is up', products.urgent.price],
              [`Premium pass: ${products.pass.days} days with ${products.pass.credits} boosts or urgent marks, word alerts, profile colours, the number of profile visitors and 6 quick tasks at once`, products.pass.price],
            ].map(([name, price]) => <div key={name} className="flex justify-between gap-4 px-4 py-3"><dt>{name}</dt><dd className="font-bold">{formatINR(price)}</dd></div>)}
          </dl>
          <p>Each is one payment to SkillBridge through Cashfree. Nothing renews by itself.</p>
        </Part>
      )}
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
  const { enabled } = usePremiumConfig();
  return (
    <Page title="Refunds and cancellations" intro={`What happens to your money when something does not work out. ${UPDATED}`}>
      <Part title="Money for a task">
        <ul>
          <li>Students pay each other directly, by UPI or in cash. SkillBridge never has that money, so it cannot return it.</li>
          <li>Pay when you have seen the work, or agree on parts for a bigger task. If something goes wrong, write in the task’s chat first and then report it. We can look at the task, warn the student or block the account.</li>
        </ul>
      </Part>
      {enabled ? (
        <>
          <Part title="Boost, Urgent and the Premium pass">
            <ul>
              <li>If your post was closed before the payment arrived, or you paid twice, the full amount goes back by itself.</li>
              <li>If something you paid for did not work, <A to="/contact">contact us</A> within 7 days and we refund the full amount.</li>
              <li>If you bought a pass by mistake, contact us within 7 days. We refund it in full if you have not used a free boost.</li>
              <li>A boost or urgent mark that worked cannot be refunded, even if nobody answered your post.</li>
            </ul>
          </Part>
          <Part title="How fast">
            <p>A refund goes to the account or card you paid with, usually within 5 to 7 working days after we start it. The pass ends by itself, so there is nothing to cancel.</p>
          </Part>
        </>
      ) : (
        <Part title="Payments to SkillBridge">
          <p>SkillBridge is free and takes no payments at the moment, so there is nothing to refund.</p>
        </Part>
      )}
      <Part title="Cancelling a task">
        <p>You can close or delete a task for free until you accept a bid. After that, agree it with the other student first.</p>
        <p>Something unclear? <A to="/contact">Contact us</A>.</p>
      </Part>
    </Page>
  );
}

export function Delivery() {
  const { enabled } = usePremiumConfig();
  return (
    <Page title="Delivery" intro={`How finished work reaches you. ${UPDATED}`}>
      <Part title="Nothing is shipped">
        <p>SkillBridge offers services between students, such as design, coding, writing and tutoring. We do not sell or ship goods, so there are no delivery charges.</p>
      </Part>
      <Part title="How and when you get the work">
        <ul>
          <li>Files and links are shared in the task’s private chat. Lessons and help in person take place where the two students agree.</li>
          <li>Every task shows its deadline. The student who bids accepts that deadline.</li>
          <li>If the work is late or missing, write in the chat first. If that does not help, report it from the task’s page.</li>
        </ul>
      </Part>
      {enabled && (
        <Part title="Boost, Urgent and the Premium pass">
          <p>They start as soon as Cashfree confirms your payment, usually within a minute.</p>
        </Part>
      )}
    </Page>
  );
}

export function Terms() {
  const { enabled } = usePremiumConfig();
  return (
    <Page title="Terms and conditions" intro={`The rules for using SkillBridge, which is run by ${OPERATOR}. By creating an account you accept them. ${UPDATED}`}>
      <Part title="What SkillBridge is">
        <p>SkillBridge helps students of the same college find each other for paid tasks, skill swaps and teams. An accepted bid is an agreement between those two students. We are not a party to it and do not employ anyone.</p>
      </Part>
      <Part title="Your account">
        <ul>
          <li>You need your own email address from a college on our list, and one account per person.</li>
          <li>Keep your password to yourself. You are responsible for what happens in your account.</li>
          <li>If you are under 18, use SkillBridge only with a parent’s or guardian’s permission.</li>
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
          <li>The price is the accepted bid, or the price of a quick task.</li>
          <li>You pay each other directly, by UPI or in cash. That is between the two of you. SkillBridge does not hold, insure or refund that money.</li>
          <li>You are responsible for any tax on what you earn.</li>
        </ul>
      </Part>
      {enabled && (
        <Part title="Boost, Urgent and the Premium pass">
          <ul>
            <li>These are optional extras that you buy from SkillBridge at the price shown. Cashfree Payments handles the payment under its own terms, and we do not see your card or bank login.</li>
            <li>They change how a post is shown. They do not promise bids or work, and never mean that we recommend somebody. Promoted posts are marked.</li>
            <li>The pass runs for the days shown and does not renew by itself. <A to="/refunds">Refunds and cancellations</A> explains the rest.</li>
            <li>All other rules still apply. We can remove a promoted post that breaks them, without a refund.</li>
          </ul>
        </Part>
      )}
      <Part title="Your work and your posts">
        <p>What you post stays yours, and you let us show it on SkillBridge. Unless you agree otherwise in the chat, finished work belongs to the person who paid for it once they have paid.</p>
      </Part>
      <Part title="When rules are broken">
        <p>We can remove posts, and warn or block accounts. You can close your account at any time by sending a support ticket.</p>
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
