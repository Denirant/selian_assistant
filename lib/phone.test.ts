import { describe, expect, it } from 'vitest';
import { formatRussianPhone, isCompleteRussianPhone } from './phone';

describe('Russian phone mask', () => {
  it.each([
    ['9111169174', '+7 (911) 116 91 74'],
    ['79111169174', '+7 (911) 116 91 74'],
    ['+7 911 116-91-74', '+7 (911) 116 91 74'],
    ['89111169174', '8 (911) 116 91 74'],
  ])('formats %s', (input, expected) => {
    expect(formatRussianPhone(input)).toBe(expected);
  });

  it('formats partial input without filling fake digits', () => {
    expect(formatRussianPhone('911')).toBe('+7 (911)');
    expect(formatRussianPhone('7')).toBe('+7');
  });

  it('accepts only a complete ten-digit subscriber number', () => {
    expect(isCompleteRussianPhone('+7 (911) 116 91 74')).toBe(true);
    expect(isCompleteRussianPhone('+7 (911) 116')).toBe(false);
  });
});
