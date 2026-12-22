"""Answer a question.

Gas and greetings are answered at once. Then Gemini picks the fact and writes the answer (llm.py).
Without Gemini, the word search picks the fact and the answer is its prepared text.
"""
import re
from typing import Literal

from app.bouch3ayb import llm
from app.bouch3ayb.search import FACTS, search, words

Lang = Literal["fr", "da", "ar"]
TOPICS = {f["id"] for f in FACTS}
DARIJA = set(
    """wach kifach chno chnou bch7al ch7al bghit khassni dyal dyali dyalkom lma mochkil kayn kayna fin chkoun ma3reftch
    3andi 3andkom taman nsift nkhtar nkhelles lmaalem lmaalems lm3alem m3a mn labas mezyan khcheb lbab nejjar talab ta7t
    kaysil chokran do dow lgaz robini khasser khasra bezzaf daba""".split()
)
GREETINGS = set("salam bonjour bonsoir salut slm labas coucou hello سلام السلام".split())
THANKS = set("merci chokran شكرا".split())
START = {
    "fr": ["Il y a de l’eau sous mon évier", "Comment ça marche ?"],
    "da": ["Lma kaysil mn ta7t lavabo", "Kifach khddama l’application?"],
    "ar": ["الما كيسيل تحت اللافابو", "كيفاش خدام التطبيق؟"],
}
HELLO = {
    "fr": "Salam ! Dites-moi ce qui ne va pas : eau, électricité ou bois.",
    "da": "Salam! Goulo liya chno lmochkil: lma, do wla lkhcheb.",
    "ar": "السلام! قولو ليا شنو المشكل: الما، الضو ولا الخشب.",
}
WELCOME = {"fr": "Avec plaisir !", "da": "Bla jmil!", "ar": "بلا جميل!"}
REFUSAL = {
    "fr": "Je ne sais pas répondre à ça. Je parle seulement de maalem : vos travaux, les prix, les offres et les maalems.",
    "da": "Hadchi ma3reftouch. Kanjaweb ghir 3la maalem: lmochkil f dar, taman, les offres w lmaalems.",
    "ar": "هادشي ما عرفتوش. كنجاوب غير على معلم: المشاكل ديال الدار، الثمن، العروض والمعلمين.",
}


def language(question: str) -> Lang:
    if any("\u0600" <= c <= "\u06ff" for c in question):
        return "ar"
    said = set(words(question)) - {"bouch3ayb", "lm3alam"}
    # 3, 7 and 9 inside a word are Arabic sounds: "3afak", "bch7al", "m9tou3".
    return "da" if said & DARIJA or any(re.search(r"[379][a-z]|[a-z][379]", w) for w in said) else "fr"


def answer(question: str, topic: str | None = None, site: str = "fr") -> dict:
    # The Arabic site is all in Arabic. On the French one, somebody who writes Darija gets Darija.
    lang = "ar" if site == "ar" else language(question)
    topic = topic if topic in TOPICS else None
    reply = {"lang": lang, "topic": topic, "source": None, "suggestions": START[lang], "refused": False}
    refusal = reply | {"text": REFUSAL[lang], "refused": True}

    def from_fact(fact: dict, text: str) -> dict:
        return reply | {
            "text": text,
            "topic": fact["id"],
            "source": fact["title_ar"] if lang == "ar" else fact["title"],
            "suggestions": fact["suggestions"][lang],
        }

    found = search(question, topic)
    best = found[0] if found else None
    if best and "danger_words" in best:  # gas: answer at once, with the prepared safety advice
        return from_fact(best, best["answers"][lang])
    if not best:
        said = words(question)
        if len(said) < 5 and GREETINGS & set(said):
            return reply | {"text": HELLO[lang]}
        if len(said) < 5 and THANKS & set(said):
            return reply | {"text": WELCOME[lang], "suggestions": []}

    written = llm.ask(question, lang, topic)
    if written:
        fact, text = written
        return from_fact(fact, text) if fact else refusal
    return from_fact(best, best["answers"][lang]) if best else refusal
