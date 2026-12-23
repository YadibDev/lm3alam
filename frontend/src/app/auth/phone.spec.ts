import { moroccanDigits, spacedPhone } from './phone';

describe('Moroccan phone numbers', () => {
  it.each([
    '612345678',
    '06 12 34 56 78',
    '+212 6 12 34 56 78',
    '00212612345678',
    '06.12-34.56 78',
  ])('reads %s', (value) => expect(moroccanDigits(value)).toBe('612345678'));

  it.each(['', '061234567', '0412345678', '+33612345678', '06123456789', 'abc'])(
    'refuses "%s"',
    (value) => expect(moroccanDigits(value)).toBeNull(),
  );

  it('spaces the digits like the design', () => {
    expect(spacedPhone('612345678')).toBe('6 12 34 56 78');
  });
});
