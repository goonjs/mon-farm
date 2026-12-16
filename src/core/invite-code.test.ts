import { describe, expect, it } from 'vitest';

import { CODE_LENGTH, isCompleteCode, pasteCode, pressCodeKey } from './invite-code';

// E02-S03 M5 (mockup e02-spec I4): six digits typed on the app's own pad; a pasted code loses spaces and dashes.
describe('invite code entry', () => {
  it('a code is six digits', () => {
    expect(CODE_LENGTH).toBe(6);
    expect(isCompleteCode('482915')).toBe(true);
    expect(isCompleteCode('48291')).toBe(false);
    expect(isCompleteCode('4829150')).toBe(false);
    expect(isCompleteCode('48291a')).toBe(false);
  });

  it('digits are added up to six and no further; back takes the last one off; other keys do nothing', () => {
    let code = '';
    for (const k of ['4', '8', '2', '9', '1', '5', '7'] as const) code = pressCodeKey(code, k);
    expect(code).toBe('482915');
    expect(pressCodeKey(code, 'back')).toBe('48291');
    expect(pressCodeKey('', 'back')).toBe('');
    expect(pressCodeKey('48', '.')).toBe('48');
    expect(pressCodeKey('48', '00')).toBe('48');
    expect(pressCodeKey('48', 'clear')).toBe('');
  });

  it('a pasted code loses spaces, dashes and anything that is not a digit, and is cut to six', () => {
    expect(pasteCode('482 915')).toBe('482915');
    expect(pasteCode('482-915')).toBe('482915');
    expect(pasteCode(' รหัสเชิญ: 4829-15 ')).toBe('482915');
    expect(pasteCode('12345678')).toBe('123456');
    expect(pasteCode('abc')).toBe('');
  });
});
