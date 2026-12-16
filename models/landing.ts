const { z }: typeof import('zod') = require('zod');
const defaults: typeof import('../db/landing.json') = require('../db/landing.json');

const vehicles = ['default', 'audi', 'mercedes-benz', 'mg'] as const;
const color = z.string().regex(/^#[a-fA-F0-9]{6}$/);
const palette = z.strictObject({ brand: color, darkBrand: color, sectionBackground: color });
export type Landing = typeof defaults & { vehicleModel?: typeof vehicles[number]; palette?: import("zod").infer<typeof palette> };

// Preserve the exact field names consumed by the Next.js components.
const text = z.string().max(4000).refine(s => !/[<>\u0000]/.test(s), 'Use plain text');
const link = text.refine(value => {
  if (/[\s\\\u0000-\u001f]/.test(value)) return false;
  if (value.startsWith('#') || /^\/(?!\/)/.test(value)) return true;
  try {
    const url = new URL(value);
    return ['https:', 'mailto:', 'tel:'].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}, 'Use a local path, anchor, HTTPS, email or telephone link');

const image = link.refine(s => /^\/(?!\/)|^https:\/\//i.test(s), 'Use a local image or HTTPS URL');

function schemaFor(sample: unknown, key = '', siblings: unknown[] = []): import('zod').ZodType {
  // A missing layout means this snapshot predates section controls.
  if (key === 'layout') {
    const { sections, ...links } = defaults.layout;
    return z.strictObject({
      sections: z.array(z.enum(sections)).min(1).max(sections.length)
        .refine(items => new Set(items).size === items.length, 'Duplicate section'),
      ...Object.fromEntries(Object.entries(links).map(([name, href]) => [name, link.default(href)]))
    }).default(defaults.layout);
  }
  if (key === 'href' && siblings === defaults.categories.categories) return link.default('#featured');
  if (key === 'fitmentDetails') return text.optional();
  if (Array.isArray(sample)) {
    if (!sample.length) throw new Error('Missing sample for ' + key);
    const item = schemaFor(sample[0], '', sample);
    return z.array(item).min(1).max(100);
  }
  if (typeof sample === 'object' && sample !== null) {
    const fields = Object.fromEntries(
      Object.entries(sample).map(([name, value]) => [name, schemaFor(value, name, siblings)])
    );
    if (sample === defaults) fields.palette = palette.optional();
    if (sample === defaults) fields.vehicleModel = z.enum(vehicles).optional();
    return z.strictObject(fields);
  }
  if (typeof sample === 'number') return z.int().min(key === 'quantity' ? 1 : 0).max(1_000_000_000);
  if (key === 'icon' || key === 'id') {
    // Only allow keys present in the component's icon or interaction map.
    const allowed = siblings.map(item => (item as Record<string, string>)[key]);
    return z.enum(allowed);
  }
  if (/href$/i.test(key)) return link;
  if (key === 'image' || key === 'webpImage') return image;
  if (key === 'email') return z.email();
  return text;
}

const landingSchema = schemaFor(defaults) as import('zod').ZodType<Landing>;

function initialHome() {
  const landing = landingSchema.parse(defaults);
  return { schemaVersion: 1, seo: landing.site.metadata, sections: [], landing };
}

module.exports = { landingSchema, initialHome };
