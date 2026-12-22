"""Bouch3ayb speaks the language of the site."""
import pytest


@pytest.fixture
def ask_on(client):
    return lambda site, question: client.post("/api/chat", json={"question": question, "site": site})


@pytest.mark.easy
@pytest.mark.parametrize("question", ["il y a une fuite", "lma kaysil", "الما كيسيل", "bonjour", "raconte une blague"])
def test_the_arabic_site_always_gets_arabic(ask_on, question):
    reply = ask_on("ar", question).json()
    assert reply["lang"] == "ar"
    assert any("\u0600" <= c <= "\u06ff" for c in reply["text"])
    assert not reply["source"] or reply["source"] == "تسرب الما"


@pytest.mark.easy
def test_the_french_site_gets_french_but_darija_is_still_understood(ask_on):
    assert ask_on("fr", "il y a une fuite").json()["lang"] == "fr"
    assert ask_on("fr", "lma kaysil").json()["lang"] == "da"


@pytest.mark.medium
@pytest.mark.parametrize(
    "question, topic",
    [
        ("عندي تسرب ديال الما", "fuite"),
        ("الضو مقطوع فالدار", "electricite"),
        ("الباب ديال الخشب ما كيتسدش", "bois"),
        ("ما عرفتش شحال نقترح ديال الثمن", "prix"),
        ("الما كيسيل تحت اللافابو", "fuite"),
        ("كيفاش خدام التطبيق؟", "marche"),
    ],
)
def test_the_first_arabic_buttons_work_without_gemini(ask_on, question, topic):
    assert ask_on("ar", question).json()["topic"] == topic


@pytest.mark.hard
def test_an_unknown_site_language_is_refused(ask_on):
    assert ask_on("en", "fuite").status_code == 422
