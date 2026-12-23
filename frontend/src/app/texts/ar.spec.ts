import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ar, arWords } from './ar.ts';
import { fr } from './fr.ts';

type Tree = { [key: string]: unknown };

/** Sample values for the parameters of the text functions, by parameter name. */
const SAMPLES: Record<string, unknown> = {
  n: 3,
  left: 120,
  minutes: 5,
  low: 100,
  high: 200,
  name: 'سعيد',
  tradeId: 'plumber',
  trade: 'سبّاك',
  area: 'الداخلة',
  problem: 'لتسرّب الماء',
  phrase: 'لتسرّب الماء',
  parts: true,
  time: '14:30',
};

function parameters(fn: (...args: unknown[]) => unknown): string[] {
  const head = fn.toString().split('=>')[0];
  return head
    .replace(/[()\s]/g, '')
    .split(',')
    .filter(Boolean);
}

function call(fn: (...args: unknown[]) => unknown, path: string): unknown {
  const names = parameters(fn);
  for (const name of names)
    assert.ok(name in SAMPLES, `${path}: no sample for the parameter "${name}"`);
  return fn(...names.map((name) => SAMPLES[name]));
}

/** Every text of a tree, with its path, functions called with the samples. */
function* allTexts(tree: Tree, path = ''): Generator<[string, string]> {
  for (const [key, value] of Object.entries(tree)) {
    const here = path ? `${path}.${key}` : key;
    if (typeof value === 'string') yield [here, value];
    else if (typeof value === 'function')
      yield [here, String(call(value as (...args: unknown[]) => unknown, here))];
    else if (Array.isArray(value))
      for (const [i, item] of value.entries()) yield [`${here}.${i}`, String(item)];
    else yield* allTexts(value as Tree, here);
  }
}

/** The same keys, and the same kind of value (text, function, list) for each key. */
function sameShape(a: Tree, b: Tree, path = ''): void {
  assert.deepEqual(Object.keys(b), Object.keys(a), `keys of ${path || 'the texts'}`);
  for (const key of Object.keys(a)) {
    const here = path ? `${path}.${key}` : key;
    const [x, y] = [a[key], b[key]];
    if (Array.isArray(x)) {
      assert.ok(Array.isArray(y), `${here} is a list`);
      assert.equal((y as unknown[]).length, x.length, `${here} has ${x.length} items`);
    } else if (typeof x === 'function') {
      assert.equal(typeof y, 'function', `${here} is a function`);
      assert.equal((y as () => unknown).length, x.length, `${here} takes ${x.length} values`);
    } else if (typeof x === 'object' && x !== null) {
      sameShape(x as Tree, y as Tree, here);
    } else {
      assert.equal(typeof y, typeof x, `${here} is a text`);
    }
  }
}

describe('Arabic texts', () => {
  it('have exactly the keys of the French texts', () => {
    sameShape(fr as unknown as Tree, ar as unknown as Tree);
  });

  it('are never empty and never show "undefined"', () => {
    for (const [path, text] of allTexts(ar as unknown as Tree)) {
      assert.ok(text.trim().length > 0, `${path} is empty`);
      assert.doesNotMatch(text, /undefined|NaN|null|\[object/, path);
    }
  });

  it('have no French or Latin words left', () => {
    // the Latin logo, the map credit, and the sentences shown in the other language on purpose
    const allowed = /maalem|OpenStreetMap/g;
    const otherLanguage = new Set(['home.taglineOther', 'home.languageOther']);
    for (const [path, text] of allTexts(ar as unknown as Tree)) {
      if (otherLanguage.has(path)) continue;
      assert.doesNotMatch(text.replace(allowed, ''), /[A-Za-zÀ-ÿ]/, `${path}: "${text}"`);
    }
  });

  it('count with the Arabic plural forms', () => {
    assert.equal(ar.offers.count(1), 'عرض واحد');
    assert.equal(ar.offers.count(2), 'عرضان');
    assert.equal(ar.offers.count(3), '3 عروض');
    assert.equal(ar.offers.count(10), '10 عروض');
    assert.equal(ar.offers.count(11), '11 عرضًا');
    assert.equal(ar.offers.count(100), '100 عرض');
    assert.equal(ar.newJob.sendTo('plumber', 12), 'إرسال إلى 12 سبّاكًا');
    assert.equal(ar.newJob.sendTo('electrician', 3), 'إرسال إلى 3 كهربائيين');
    assert.equal(ar.newJob.sendTo('carpenter', 1), 'إرسال إلى نجّار واحد');
    assert.equal(ar.sent.minutesLong(30), '30 دقيقة');
    assert.equal(ar.sent.minutesLong(5), '5 دقائق');
    assert.equal(ar.sent.minutesLong(2), 'دقيقتين');
    assert.equal(ar.sent.minutes(30), '30 دقيقة'); // the whole word: "د" alone is not clear
    assert.equal(ar.sent.minutes(5), '5 دقائق');
    assert.equal(ar.offers.reviews(12), '12 تقييمًا');
    assert.equal(ar.finish.star(5), '5 نجمات');
  });

  it('keep Latin names in their place with isolate marks', () => {
    assert.equal(ar.offers.taken('Said'), 'أخذ \u2068Said\u2069 عملًا آخر للتوّ.');
    assert.equal(ar.job.late('Said', 25), 'تأخّر \u2068Said\u2069 25 دقيقة');
  });

  it('have words for the problems and the workers', () => {
    assert.equal(arWords.problemA('leak'), 'لتسرّب الماء');
    assert.equal(arWords.problemA('plumber_other'), null);
    assert.equal(arWords.problemYour('plumber_other'), 'لطلبك');
    assert.equal(arWords.workers('plumber', 1), 'سبّاك');
    assert.equal(
      ar.price.usual(arWords.problemA('leak'), 100, 200),
      'الثمن المعتاد لتسرّب الماء: من 100 إلى 200 درهم',
    );
  });

  it('leave the French texts as they were', () => {
    assert.equal(fr.newJob.sendTo('plumber', 12), 'Envoyer à 12 plombiers');
    assert.equal(fr.offers.count(1), '1 offre');
  });
});
