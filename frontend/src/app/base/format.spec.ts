import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  amount,
  dayAndMonth,
  minutesSince,
  minutesUntil,
  phoneNumber,
  rating,
  setFormatLanguage,
} from './format.ts';

describe('format', () => {
  it('writes notes with a comma', () => {
    assert.equal(rating(4.9), '4,9');
    assert.equal(rating(5), '5,0');
    assert.equal(rating(null), '');
  });
  it('writes big prices in groups', () => {
    assert.equal(amount(250), '250');
    assert.match(amount(1500), /^1\s1500$|^1\u202f500$|^1\u00a0500$/);
  });
  it('counts minutes on the server clock', () => {
    const now = Date.parse('2026-12-22T10:00:00Z');
    // the phone is 2 minutes late: the server is 120 000 ms ahead
    assert.equal(minutesUntil('2026-12-22T10:30:00Z', 120000, now), 28);
    assert.equal(minutesUntil('2026-12-22T09:00:00Z', 0, now), 0);
    assert.equal(minutesSince('2026-12-22T09:40:00Z', 0, now), 20);
    assert.equal(minutesSince('2026-12-22T10:10:00Z', 0, now), 0);
  });
  it('writes the month in the language of the pages, with Latin digits', () => {
    assert.equal(dayAndMonth('2026-12-12T10:00:00Z'), '12 déc.');
    setFormatLanguage('ar');
    assert.equal(dayAndMonth('2026-12-12T10:00:00Z'), '12 دجنبر');
    assert.equal(amount(1500).replace(/\s/g, ' '), '1 500');
    setFormatLanguage('fr');
    assert.equal(dayAndMonth('2026-12-12T10:00:00Z'), '12 déc.');
  });
  it('writes Moroccan phone numbers in groups', () => {
    assert.equal(phoneNumber('+212661234567'), '+212 6 61 23 45 67');
    assert.equal(phoneNumber('+33 1 23'), '+33 1 23');
  });
});
