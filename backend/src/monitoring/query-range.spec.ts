import { BadRequestException } from '@nestjs/common';
import { getQueryRange } from './query-range';

describe('getQueryRange', () => {
  it('rejects reversed date ranges', () => {
    expect(() =>
      getQueryRange('2026-11-29T12:00:00Z', '2026-11-29T11:00:00Z'),
    ).toThrow(BadRequestException);
  });

  it('rejects ranges longer than 90 days', () => {
    expect(() =>
      getQueryRange('2026-01-01T00:00:00Z', '2026-04-02T00:00:00Z'),
    ).toThrow(BadRequestException);
  });
});
