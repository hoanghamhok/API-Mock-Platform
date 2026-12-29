import { Transform } from 'class-transformer';

/** Removes spaces around a value before it is validated. Not for passwords. */
export function Trim() {
  return Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
}

/** Email addresses are stored in lower case, so `Linh@x.com` and `linh@x.com` are one person. */
export function NormalizeEmail() {
  return Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value));
}
