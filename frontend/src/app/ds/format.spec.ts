import { formatAmount, formatClock, formatRate, parseAmount, toLatinDigits } from './format';

describe('format', () => {
  it('formats amounts with the code in front and the currency decimals', () => {
    expect(formatAmount(250000, 'USD')).toBe('USD 250,000.00');
    expect(formatAmount(1234.5, 'KWD')).toBe('KWD 1,234.500');
    expect(formatAmount(1500, 'JPY')).toBe('JPY 1,500');
    expect(formatAmount(12172450, 'EGP', 'arab')).toBe('EGP ١٢,١٧٢,٤٥٠.٠٠');
  });

  it('formats rates with 4 decimals', () => {
    expect(formatRate(48.6898)).toBe('48.6898');
    expect(formatRate(1)).toBe('1.0000');
  });

  it('reads what people type', () => {
    expect(parseAmount('250,000')).toBe(250000);
    expect(parseAmount('250k')).toBe(250000);
    expect(parseAmount('1.5m')).toBe(1500000);
    expect(parseAmount('٢٥٠٬٠٠٠٫٥')).toBe(250000.5);
    expect(parseAmount('12.345', 'USD')).toBe(12.35);
    expect(parseAmount('12.3456', 'KWD')).toBe(12.346);
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount('1.2.3')).toBeNull();
  });

  it('converts Arabic-Indic digits', () => {
    expect(toLatinDigits('٠١٢٣٤٥٦٧٨٩')).toBe('0123456789');
  });

  it('formats clocks as m:ss', () => {
    expect(formatClock(600)).toBe('10:00');
    expect(formatClock(65)).toBe('1:05');
    expect(formatClock(-3)).toBe('0:00');
  });
});
