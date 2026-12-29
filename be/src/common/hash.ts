import { createHash } from 'crypto';

/**
 * For long random tokens and for comparing documents. Passwords need bcrypt instead, because
 * people choose short ones that can be guessed.
 */
export function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex');
}
