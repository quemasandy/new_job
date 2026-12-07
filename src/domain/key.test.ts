import { describe, expect, it } from 'vitest';
import { opportunityKey } from './key';

const base = { source: null, externalId: null, url: null, companyName: 'Nimbus Labs', title: 'Senior Backend Engineer' };

describe('opportunityKey', () => {
  it('uses source and externalId', () => {
    expect(opportunityKey({ ...base, source: 'greenhouse', externalId: '123' })).toBe('greenhouse:123');
  });
  it('falls back to normalized url', () => {
    expect(opportunityKey({ ...base, url: 'http://www.example.com/jobs/1/?utm_source=x' })).toBe(
      'url:https://example.com/jobs/1',
    );
  });
  it('falls back to url when only one of source/externalId exists', () => {
    expect(opportunityKey({ ...base, source: 'greenhouse', url: 'https://a.com/x' })).toBe('url:https://a.com/x');
  });
  it('falls back to manual slugs', () => {
    expect(opportunityKey(base)).toBe('manual:nimbus-labs|senior-backend-engineer');
    expect(opportunityKey({ ...base, url: 'no es url' })).toBe('manual:nimbus-labs|senior-backend-engineer');
  });
  it('strips accents', () => {
    expect(opportunityKey({ ...base, companyName: 'Ingeniería Ñandú!', title: ' Líder ' })).toBe(
      'manual:ingenieria-nandu|lider',
    );
  });
});
