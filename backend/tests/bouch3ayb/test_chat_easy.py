"""EASY: a clear French question must reach the right fact."""
import pytest

pytestmark = pytest.mark.easy


@pytest.mark.parametrize(
    "question, topic",
    [
        ("Il y a de l’eau sous mon évier", "fuite"),
        ("mes toilettes sont bouchées", "plomberie"),
        ("la prise ne marche pas", "electricite"),
        ("ma porte ferme mal", "bois"),
        ("ça sent le gaz", "gaz"),
        ("Quels métiers proposez-vous ?", "metiers"),
        ("Comment ça marche ?", "marche"),
        ("Comment envoyer ma demande ?", "demande"),
        ("combien ça coûte ?", "prix"),
        ("Combien coûte la visite ?", "visite"),
        ("Comment choisir une offre ?", "offres"),
        ("Combien de temps pour choisir ?", "delai"),
        ("Comment annuler ma demande ?", "annuler"),
        ("Les maalems sont-ils vérifiés ?", "confiance"),
        ("Comment payer ?", "paiement"),
        ("je veux devenir maalem", "devenir"),
        ("je n'ai pas reçu le code sms", "connexion"),
        ("J’ai un problème avec le maalem", "aide"),
        ("qui es-tu bouch3ayb ?", "bouch3ayb"),
    ],
)
def test_finds_the_right_fact(ask, question, topic):
    assert ask(question)["topic"] == topic


def test_answer_has_text_source_and_suggestions(ask):
    answer = ask("Il y a de l’eau sous mon évier")
    assert "100 à 200 DH" in answer["text"]
    assert answer["source"] == "Fuite d’eau"
    assert answer["suggestions"]
    assert answer["refused"] is False


@pytest.mark.parametrize("question", ["Comment créer un compte ?", "kifach ndkhel l compte?", "كيفاش ندخل للكونط؟"])
def test_login_answer_is_the_login_of_the_site(ask, question):
    answer = ask(question)
    assert answer["topic"] == "connexion"
    assert "Google" in answer["text"] and "WhatsApp" not in answer["text"] and "واتساب" not in answer["text"]


def test_greeting(ask):
    answer = ask("bonjour")
    assert "Salam" in answer["text"]
    assert answer["refused"] is False


def test_thanks(ask):
    assert ask("merci")["text"] == "Avec plaisir !"


def test_the_name_bouch3ayb_does_not_make_a_french_question_darija(ask):
    assert ask("qui es-tu bouch3ayb ?")["lang"] == "fr"
