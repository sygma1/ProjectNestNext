import { BadRequestException } from '@nestjs/common';

const MAX_RANGE_MS = 90 * 24 * 60 * 60 * 1000;

export function getQueryRange(
  from?: string,
  to?: string,
): {
  gte: Date;
  lte: Date;
} {
  const end = to ? new Date(to) : new Date();
  const start = from
    ? new Date(from)
    : new Date(end.getTime() - 24 * 60 * 60 * 1000);

  if (start > end) {
    throw new BadRequestException('The from date must be before the to date');
  }
  if (end.getTime() - start.getTime() > MAX_RANGE_MS) {
    throw new BadRequestException('The maximum query range is 90 days');
  }
  return { gte: start, lte: end };
}
