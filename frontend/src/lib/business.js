/**
 * Who runs SkillBridge. Cashfree and Indian consumer rules want these on the site.
 * They come from the VITE_BUSINESS_* and VITE_CONTACT_* settings (see .env.example),
 * The email and phone below are used when those are empty. A missing name or address is not shown.
 */
const read = (value) => (value ?? '').trim();

export const BUSINESS = {
  name: read(import.meta.env.VITE_BUSINESS_NAME),
  email: read(import.meta.env.VITE_CONTACT_EMAIL) || 'kruthin123@gmail.com',
  phone: read(import.meta.env.VITE_CONTACT_PHONE) || '+91 86862 36409',
  address: read(import.meta.env.VITE_CONTACT_ADDRESS),
};

export const OPERATOR = BUSINESS.name || 'SkillBridge';
