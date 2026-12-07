import { normalizeUrl } from './url';

export type OpportunityKeyInput = {
  source?: string | null;
  externalId?: string | null;
  url?: string | null;
  companyName: string;
  title: string;
};

function slug(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Stable per-vacancy key: source:externalId, else normalized URL, else manual slugs. */
export function opportunityKey(o: OpportunityKeyInput): string {
  if (o.source && o.externalId) return `${o.source}:${o.externalId}`;
  const url = o.url ? normalizeUrl(o.url) : null;
  if (url) return `url:${url}`;
  return `manual:${slug(o.companyName)}|${slug(o.title)}`;
}
