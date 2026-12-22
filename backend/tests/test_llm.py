"""Gemini reads all the facts, picks the right one and answers. It must never make the chat worse."""
import io
import json
import time
import urllib.error

import pytest

from app.bouch3ayb import llm

FUITE = "il y a une fuite sous mon évier"


@pytest.fixture
def gemini(monkeypatch):
    """Stands in for Google's server. Set .fact, .text or .error; .sent keeps the requests."""

    class Server:
        fact, text, error, finish = "fuite", "Coupez l’eau, puis appelez un plombier.", None, "STOP"

        def __init__(self):
            self.sent = []

        def __call__(self, request, timeout):
            self.sent.append(request)
            if self.error:
                raise self.error
            words = json.dumps({"fact": self.fact, "answer": self.text})
            body = {"candidates": [{"content": {"parts": [{"text": words}]}, "finishReason": self.finish}]}
            return io.BytesIO(json.dumps(body).encode())

    server = Server()
    llm.remembered.clear()
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setattr(llm.urllib.request, "urlopen", server)
    return server


@pytest.mark.easy
def test_gemini_writes_the_answer(ask, gemini):
    reply = ask(FUITE)
    assert reply["text"] == gemini.text
    assert reply["topic"] == "fuite" and reply["source"]


@pytest.mark.easy
def test_without_a_key_nothing_is_sent(ask, gemini, monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY")
    assert "plombier" in ask(FUITE)["text"]
    assert gemini.sent == []


@pytest.mark.medium
def test_gemini_understands_a_question_the_word_search_does_not(ask, gemini):
    gemini.fact, gemini.text = "metiers", "Pour le moment, nous travaillons à Agadir."
    reply = ask("ana mn inezgane wach kayn")
    assert reply["topic"] == "metiers" and reply["text"] == gemini.text and not reply["refused"]


@pytest.mark.medium
def test_gemini_corrects_a_wrong_word_search(ask, gemini):
    gemini.fact, gemini.text = "aide", "Choisissez « Problème » sur la page du travail."
    assert ask("je suis pas content du travail")["topic"] == "aide"


@pytest.mark.medium
@pytest.mark.parametrize(
    ("question", "words"), [(FUITE, "Fermez d’abord"), ("lma kaysil", "Seddo lma"), ("الما كيسيل", "سدّو الما من")]
)
def test_the_facts_are_sent_in_the_language_of_the_client(ask, gemini, question, words):
    ask(question)
    sent = gemini.sent[0].data.decode()
    assert words in sent and question in sent


@pytest.mark.medium
def test_gemini_knows_the_last_topic(ask, gemini):
    ask("c’est combien ?", topic="fuite")
    assert "Fuite d’eau" in json.loads(gemini.sent[0].data)["contents"][0]["parts"][0]["text"]


@pytest.mark.medium
def test_the_key_is_in_a_header_not_in_the_address(ask, gemini):
    ask(FUITE)
    assert "test-key" not in gemini.sent[0].full_url
    assert gemini.sent[0].get_header("X-goog-api-key") == "test-key"


@pytest.mark.hard
def test_when_no_fact_helps_it_refuses(ask, gemini):
    gemini.fact, gemini.text = "none", "Un iPhone coûte cher."
    reply = ask("combien coûte un iPhone ?")
    assert reply["refused"] and "iPhone" not in reply["text"]


@pytest.mark.hard
@pytest.mark.parametrize(
    "error",
    [
        TimeoutError(),
        urllib.error.URLError("no internet"),
        urllib.error.HTTPError("u", 429, "quota", {}, io.BytesIO(b"")),
    ],
)
def test_when_gemini_is_down_the_word_search_answers(ask, gemini, error):
    gemini.error = error
    assert "100 à 200 DH" in ask(FUITE)["text"]


@pytest.mark.hard
@pytest.mark.parametrize("text", ["Cela coûte 50 DH.", "Entre 100 et 900 DH.", "هادشي كيدير ٩٠٠ درهم", "", "a" * 900])
def test_an_invented_price_or_a_bad_text_is_not_shown(ask, gemini, text):
    gemini.text = text
    assert "100 à 200 DH" in ask(FUITE)["text"]


@pytest.mark.hard
@pytest.mark.parametrize("fact", ["politique", None, 7])
def test_an_unknown_fact_is_not_trusted(ask, gemini, fact):
    gemini.fact = fact
    assert "100 à 200 DH" in ask(FUITE)["text"]


@pytest.mark.hard
def test_a_cut_answer_is_not_shown(ask, gemini):
    gemini.finish = "MAX_TOKENS"
    assert "100 à 200 DH" in ask(FUITE)["text"]


@pytest.mark.hard
@pytest.mark.parametrize("question", ["ça sent le gaz", "ri7t lgaz f lkouzina", "salam", "chokran"])
def test_gas_and_greetings_do_not_wait_for_gemini(ask, gemini, question):
    ask(question)
    assert gemini.sent == []


@pytest.mark.hard
def test_gas_found_by_gemini_gets_the_prepared_safety_answer(ask, gemini):
    gemini.fact, gemini.text = "gaz", "Ouvrez la fenêtre."
    assert "secours" in ask("la bouteille de la cuisine siffle")["text"]


@pytest.mark.hard
def test_a_second_model_answers_when_the_first_is_not_available(ask, gemini):
    first_call = gemini.__call__

    def not_found_once(request, timeout):
        if not gemini.sent:
            gemini.sent.append(request)
            raise urllib.error.HTTPError("u", 404, "no such model", {}, io.BytesIO(b""))
        return first_call(request, timeout)

    llm.urllib.request.urlopen = not_found_once  # the gemini fixture puts the real one back
    assert ask(FUITE)["text"] == gemini.text
    assert gemini.sent[0].full_url != gemini.sent[1].full_url


@pytest.mark.hard
def test_when_the_first_model_is_slow_the_second_answers(ask, gemini, monkeypatch):
    monkeypatch.setattr(llm, "NEXT_AFTER", 0.05)

    def first_is_slow(request, timeout):
        if llm.MODELS[0] in request.full_url:
            time.sleep(1)
        return gemini(request, timeout)

    monkeypatch.setattr(llm.urllib.request, "urlopen", first_is_slow)
    began = time.monotonic()
    assert ask(FUITE)["text"] == gemini.text
    assert time.monotonic() - began < 0.8


@pytest.mark.medium
def test_the_same_question_is_sent_only_once(ask, gemini):
    assert ask(FUITE) == ask(FUITE)
    assert len(gemini.sent) == 1


@pytest.mark.hard
def test_a_failure_is_not_remembered(ask, gemini):
    gemini.error = TimeoutError()
    ask(FUITE)
    gemini.error = None
    assert ask(FUITE)["text"] == gemini.text
