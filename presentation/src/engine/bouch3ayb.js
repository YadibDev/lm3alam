/*
  Bouch3ayb without the network: the same word search (BM25) as backend/app/bouch3ayb/search.py
  and the same choice of language as chat.py. The facts and the word lists come from the project.
*/
const K1 = 1.2, B = 0.75, MIN_SCORE = 1;

export function createHelper({ facts, stop, weak, same, darija, greetings, thanks, hello, welcome, refusal }) {
  const stopWords = new Set(stop);

  function words(text) {
    const plain = text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/œ/g, 'oe').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
    return plain.match(/[a-z0-9\u0600-\u06ff]+/g) ?? [];
  }
  function root(word) {
    word = Object.hasOwn(same, word) ? same[word] : word;
    if (word.length <= 4) return word;
    return word[0] >= '\u0600' ? word.replace(/^[وبفل]?ال|^لل/, '') : word.replace(/(es|s|e)$/, '');
  }
  const tokens = (text) => words(text).filter((word) => !stopWords.has(word)).map(root);
  const count = (list) => list.reduce((map, word) => map.set(word, (map.get(word) || 0) + 1), new Map());

  function oneTypoApart(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < Math.min(a.length, b.length) && a[i] === b[i]) i++;
    return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
  }

  const weakWords = new Set(weak.map(root));
  const subjectOf = (fact) => tokens(`${fact.title} ${fact.keywords}`);
  const counts = facts.map((fact) => {
    const subject = subjectOf(fact);
    return count([...subject, ...subject, ...subject, ...tokens(`${fact.answers.fr} ${fact.answers.da}`)]);
  });
  const total = (map) => [...map.values()].reduce((sum, n) => sum + n, 0);
  const average = counts.reduce((sum, map) => sum + total(map), 0) / facts.length;
  const factsWith = count(counts.flatMap((map) => [...map.keys()]));
  const subjects = [...new Set(facts.flatMap(subjectOf))].sort();
  const danger = new Map(facts.flatMap((fact) => tokens(fact.danger_words ?? '').map((word) => [word, fact])));

  function known(word) {
    if (factsWith.has(word)) return word;
    if (word.length < 5) return null;
    return subjects.find((subject) => subject.length > 3 && oneTypoApart(word, subject)) ?? null;
  }

  /* Best facts first, with their score. */
  function search(question) {
    const asked = tokens(question);
    const dangerous = asked.find((word) => danger.has(word));
    if (dangerous) return [{ fact: danger.get(dangerous), score: Infinity }];
    const found = new Set(asked.map(known).filter(Boolean));
    const strong = [...found].some((word) => subjects.includes(word) && !weakWords.has(word));
    if (!found.size || (!strong && asked.some((word) => known(word) === null))) return [];
    return facts
      .map((fact, i) => {
        let score = 0;
        for (const word of found) {
          const n = counts[i].get(word);
          if (!n) continue;
          const rarity = Math.log(1 + (facts.length - factsWith.get(word) + 0.5) / (factsWith.get(word) + 0.5));
          score += (strong && weakWords.has(word) ? 0.2 : 1) * rarity * ((n * (K1 + 1)) / (n + K1 * (1 - B + (B * total(counts[i])) / average)));
        }
        return { fact, score };
      })
      .filter(({ score }) => score > MIN_SCORE)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
  }

  function language(question) {
    if (/[\u0600-\u06ff]/.test(question)) return 'ar';
    const said = words(question).filter((word) => word !== 'bouch3ayb' && word !== 'lm3alam');
    return said.some((word) => darija.includes(word) || /[379][a-z]|[a-z][379]/.test(word)) ? 'da' : 'fr';
  }

  function answer(question) {
    const lang = language(question), best = search(question), said = words(question);
    const reply = { lang, best };
    if (best.length) return { ...reply, kind: best[0].score === Infinity ? 'danger' : 'found', id: best[0].fact.id, text: best[0].fact.answers[lang] };
    if (said.length < 5 && said.some((word) => greetings.includes(word))) return { ...reply, kind: 'chat', id: 'hello', text: hello[lang] };
    if (said.length < 5 && said.some((word) => thanks.includes(word))) return { ...reply, kind: 'chat', id: 'welcome', text: welcome[lang] };
    return { ...reply, kind: 'none', id: 'refusal', text: refusal[lang] };
  }

  const fact = (id) => facts.find((one) => one.id === id);
  return { answer, search, fact };
}
