const { z } = require('zod');
const { fail, uuid } = require('../routes/http');

const plain = (max) => z.string().max(max).refine(value => !/[<>\u0000]/u.test(value), 'Use plain text');
const url = plain(2048).refine(value => {
  if (/[\\\u0000-\u0020\u007f]/u.test(value)) return false;
  if (value.startsWith('/')) return !value.startsWith('//');
  try {
    const parsed = new URL(value);
    return ['https:', 'http:', 'mailto:', 'tel:'].includes(parsed.protocol) && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}, 'Use a safe URL');
const link = z.strictObject({ label: plain(100).min(1), url });
const image = { imageId: uuid.optional() };
const base = {
  id: z.string().regex(/^[A-Za-z0-9_-]{1,80}$/), visible: z.boolean(),
  style: z.strictObject({
    alignment: z.enum(['left','center','right']).optional(), theme: z.enum(['light','dark','brand']).optional()
  }).optional(),
  animation: z.strictObject({ type: z.enum(['none','fade-in','slide-up']), enabled: z.boolean() }).optional()
};
const heading = plain(200);
const description = plain(4000);
const card = z.strictObject({ title: heading, description, ...image, link: link.optional() });
const sectionFields = {
  hero: { heading: heading.min(1), description: description.optional(), ...image, button: link.optional() },
  features: { heading, items: z.array(card).max(50) },
  services: { heading, items: z.array(card).max(50) },
  testimonials: { heading, items: z.array(z.strictObject({ name: heading, quote: description, ...image })).max(50) },
  contact: { heading, description: description.optional(), links: z.array(link).max(30) },
  footer: { heading: heading.optional(), description: description.optional(), links: z.array(link).max(50), ...image }
};
const section = z.discriminatedUnion('type', Object.entries(sectionFields).map(([type, fields]) =>
  z.strictObject({ ...base, type: z.literal(type), content: z.strictObject(fields) })));
const seo = z.strictObject({ title: heading, description: plain(500) });
const page = z.strictObject({ schemaVersion: z.literal(1), seo,
  landing: require('./landing.ts').landingSchema.optional(),
  sections: z.array(section).max(100) })
  .superRefine(({ sections }, context) => {
    const ids = new Set();
    sections.forEach(({ id }, index) => {
      if (ids.has(id)) context.addIssue({ code: 'custom', path: ['sections', index, 'id'], message: 'Section IDs must be unique' });
      ids.add(id);
    });
  });
function parseContent(kind, value) {
  if (kind !== 'page') throw new Error('Expected page content');
  if (Buffer.byteLength(JSON.stringify(value ?? null)) > 512 * 1024) {
    fail(413, 'PAYLOAD_TOO_LARGE', 'Content exceeds 512 KiB');
  }
  return page.parse(value);
}
module.exports = { parseContent };
