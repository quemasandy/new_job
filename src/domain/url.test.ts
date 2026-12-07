import { describe, expect, it } from 'vitest';
import { normalizeUrl } from './url';

describe('normalizeUrl', () => {
  it('normalizes scheme, www, trailing slash, fragment and tracking params', () => {
    expect(normalizeUrl('http://www.Example.com/jobs/123/?utm_source=x&gh_src=y#apply')).toBe(
      'https://example.com/jobs/123',
    );
  });
  it('keeps non-tracking params', () => {
    expect(normalizeUrl('https://boards.example.com/jobs?gh_jid=42&ref=a&trk=b')).toBe(
      'https://boards.example.com/jobs?gh_jid=42',
    );
  });
  it('removes other tracking params', () => {
    expect(normalizeUrl('https://x.com/a?source=1&lever-origin=2&trackingId=3&utm_campaign=4')).toBe(
      'https://x.com/a',
    );
  });
  it('keeps the root slash', () => {
    expect(normalizeUrl('http://www.example.com/')).toBe('https://example.com/');
  });
  it('returns null for invalid input', () => {
    expect(normalizeUrl('no es url')).toBeNull();
    expect(normalizeUrl('')).toBeNull();
    expect(normalizeUrl('mailto:a@b.com')).toBeNull();
  });
});
