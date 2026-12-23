"""Find the facts that match a question (the "R" of RAG), with BM25 word search.

Works on French, Darija in Latin letters ("lma kaysil") and Arabic letters.
"""
import json
import math
import re
import unicodedata
from collections import Counter
from pathlib import Path

FACTS = json.loads((Path(__file__).parent / "knowledge.json").read_text(encoding="utf-8"))

# Words with no meaning for the search.
STOP_WORDS = set(
    """a ai ca ce ces cest c d de des du dans elle en est et eu il ils j je l la le les leur m ma mais me mes moi mon n
    ne nous on ou par pas pour qu que quel quelle quels quelles quoi s sa se ses si son sont sur t te tu un une vos
    votre vous y chez avec faut ont etre avoir fait faire peut puis comment
    chi dyal dyali dyalkom f fin fih w wla wach mn l li b bach had hada hadi ana 3la ila rah kayn kayna kifach chno
    chnou ach bghit khassni salam 3andi m3a liya
    في من على واش شنو عندي بغيت ديال ديالي ديالكم اللي لي باش مع هو هي انا ليا فيه كاين كاينه ما ولا او هاد شي عفاك
    خاصني خاصنا دابا بزاف الدار فالدار دار مزيان""".split()
)
# Words that say little alone ("combien"): they never prove that a question is about maalem.
WEAK_WORDS = """maalem maalems lmaalem lmaalems prix cout coute payer cher taman bch7al ch7al combien temps vite rapide
    probleme mochkil aide marche fonctionne carte change changer message photo qui nta idee site ville voiture bois eau
    courant porte fin chkoun
    ثمن الثمن بشحال شحال مشكل معلم المعلم معلمين المعلمين كيفاش وقت الوقت تحت شكون""".split()
SAME_WORD = {
    "combien": "prix", "couter": "coute", "coutent": "coute", "tarifs": "tarif",
    "bouchees": "bouchee", "payes": "paye", "paie": "payer", "paye": "payer",
}  # fmt: skip

K1, B = 1.2, 0.75  # usual BM25 settings
MIN_SCORE = 1.0


def words(text: str) -> list[str]:
    text = unicodedata.normalize("NFD", text.lower())
    text = "".join(c for c in text if not unicodedata.combining(c))  # é -> e
    text = text.replace("œ", "oe").replace("ة", "ه").replace("ى", "ي")
    return re.findall(r"[a-z0-9\u0600-\u06ff]+", text)


def _root(word: str) -> str:
    word = SAME_WORD.get(word, word)
    if len(word) <= 4:
        return word
    if word[0] >= "\u0600":
        return re.sub(r"^[وبفل]?ال|^لل", "", word)
    return re.sub(r"(es|s|e)$", "", word)


def tokens(text: str) -> list[str]:
    return [_root(w) for w in words(text) if w not in STOP_WORDS]


def _one_typo_apart(a: str, b: str) -> bool:
    if abs(len(a) - len(b)) > 1:
        return False
    i = 0
    while i < min(len(a), len(b)) and a[i] == b[i]:
        i += 1
    return a[i + 1 :] == b[i + 1 :] or a[i:] == b[i + 1 :] or a[i + 1 :] == b[i:]


_WEAK = {_root(w) for w in WEAK_WORDS}
_COUNTS = [
    Counter(tokens(f"{f['title']} {f['keywords']}") * 3 + tokens(f"{f['answers']['fr']} {f['answers']['da']}"))
    for f in FACTS
]
_AVERAGE = sum(c.total() for c in _COUNTS) / len(FACTS)
_FACTS_WITH = Counter(word for c in _COUNTS for word in c)
_SUBJECT_WORDS = sorted({t for f in FACTS for t in tokens(f"{f['title']} {f['keywords']}")})
_DANGER = {t: f for f in FACTS for t in tokens(f.get("danger_words", ""))}


def _known(word: str) -> str | None:
    if word in _FACTS_WITH:
        return word
    if len(word) < 5:
        return None
    return next((w for w in _SUBJECT_WORDS if len(w) > 3 and _one_typo_apart(word, w)), None)


def search(question: str, topic: str | None = None, limit: int = 3) -> list[dict]:
    """Best facts first. Empty when the question is not about maalem."""
    asked = tokens(question)
    found = {k for w in asked if (k := _known(w))}
    # Safety: a gas smell comes before any other subject.
    danger = next((_DANGER[w] for w in asked if w in _DANGER), None)
    if danger:
        return [danger]
    strong = any(w in _SUBJECT_WORDS and w not in _WEAK for w in found)
    if not found or (not strong and any(_known(w) is None for w in asked)):
        return []

    scores = []
    for fact, count in zip(FACTS, _COUNTS):
        score = 0.0
        for w in found & count.keys():
            rarity = math.log(1 + (len(FACTS) - _FACTS_WITH[w] + 0.5) / (_FACTS_WITH[w] + 0.5))
            weight = 0.2 if strong and w in _WEAK else 1
            score += weight * rarity * count[w] * (K1 + 1) / (count[w] + K1 * (1 - B + B * count.total() / _AVERAGE))
        if not strong and fact["id"] == topic:
            score *= 4  # "c'est combien ?" is about the subject just before
        if score > MIN_SCORE:
            scores.append((score, fact))
    scores.sort(key=lambda s: s[0], reverse=True)
    return [fact for _, fact in scores[:limit]]
