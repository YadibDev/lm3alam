"""MEDIUM: Darija, Arabic letters, typing mistakes and follow-up questions."""
import pytest

pytestmark = pytest.mark.medium


@pytest.mark.parametrize(
    "question, topic",
    [
        ("Lma kaysil mn ta7t lavabo", "fuite"),
        ("robini khasser", "plomberie"),
        ("do m9tou3", "electricite"),
        ("chi plombier 3afak", "plomberie"),
        ("lbab makaytsedch", "bois"),
        ("bch7al la visite?", "visite"),
        ("Kifach nkhtar offre?", "offres"),
        ("Wach lmaalems mverifyin?", "confiance"),
        ("Kifach nannuler talab?", "annuler"),
    ],
)
def test_darija(ask, question, topic):
    answer = ask(question)
    assert (answer["topic"], answer["lang"]) == (topic, "da")


@pytest.mark.parametrize(
    "question, topic",
    [
        ("عندي الما كيسيل تحت اللافابو", "fuite"),
        ("الضو مقطوع فالدار", "electricite"),
        ("الباب ما كيتسدش", "bois"),
        ("شميت ريحة الغاز", "gaz"),
        ("الطواليط مخنوقة", "plomberie"),
        ("كيفاش نخلص؟", "paiement"),
        ("شكون نتا", "bouch3ayb"),
    ],
)
def test_arabic_letters(ask, question, topic):
    answer = ask(question)
    assert (answer["topic"], answer["lang"]) == (topic, "ar")


@pytest.mark.parametrize(
    "question, topic",
    [
        ("j'ai une fuitte", "fuite"),
        ("electrisien svp", "electricite"),
        ("je cherche un plonbier", "plomberie"),
        ("MA PORTE FERME MAL !!!", "bois"),
    ],
)
def test_typing_mistakes(ask, question, topic):
    assert ask(question)["topic"] == topic


def test_follow_up_uses_the_last_subject(ask):
    assert ask("c'est combien ?", topic="fuite")["topic"] == "fuite"


def test_every_suggestion_can_be_answered(ask):
    """Follow each suggested question: none may lead to a refusal."""
    todo = ["Il y a de l’eau sous mon évier", "Lma kaysil mn ta7t lavabo", "الما كيسيل تحت اللافابو"]
    seen = set()
    while todo:
        question = todo.pop()
        if question in seen:
            continue
        seen.add(question)
        answer = ask(question)
        assert not answer["refused"], question
        todo += answer["suggestions"]
    assert len(seen) > 20
