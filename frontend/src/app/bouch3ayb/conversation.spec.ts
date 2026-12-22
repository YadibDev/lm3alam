import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ChatAnswer } from './chat-api';
import { Conversation } from './conversation';

const FUITE: ChatAnswer = {
  text: 'Il vous faut un plombier.',
  lang: 'fr',
  topic: 'fuite',
  source: 'Fuite d’eau',
  suggestions: ['C’est combien ?'],
  refused: false,
};

describe('Conversation', () => {
  let chat: Conversation;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    chat = TestBed.inject(Conversation);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  describe('easy', () => {
    it('sends the question to the API and shows the answer with its source', async () => {
      const sent = chat.send('il y a une fuite');
      const call = http.expectOne('/api/chat');
      expect(call.request.method).toBe('POST');
      expect(call.request.body).toEqual({ question: 'il y a une fuite', topic: null, site: 'fr' });
      call.flush(FUITE);
      expect(await sent).toEqual(FUITE);
      expect(chat.messages()).toEqual([
        { from: 'me', text: 'il y a une fuite' },
        { from: 'bot', text: FUITE.text, source: 'Fuite d’eau' },
      ]);
      expect(chat.suggestions()).toEqual(['C’est combien ?']);
    });

    it('does not send an empty message', async () => {
      expect(await chat.send('   ')).toBeNull();
      expect(chat.messages()).toEqual([]);
    });
  });

  describe('medium', () => {
    it('remembers the topic, so "c’est combien ?" is about the leak', async () => {
      const first = chat.send('fuite');
      http.expectOne('/api/chat').flush(FUITE);
      await first;
      const second = chat.send('c’est combien ?');
      const call = http.expectOne('/api/chat');
      expect(call.request.body.topic).toBe('fuite');
      call.flush(FUITE);
      await second;
    });

    it('hides the old suggestions while the answer is coming', async () => {
      const first = chat.send('fuite');
      http.expectOne('/api/chat').flush(FUITE);
      await first;
      const second = chat.send('et demain ?');
      expect(chat.busy()).toBe(true);
      expect(chat.suggestions()).toEqual([]);
      http.expectOne('/api/chat').flush(FUITE);
      await second;
      expect(chat.busy()).toBe(false);
    });
  });

  describe('writing word by word', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());
    const shown = () => {
      const text = chat.messages().at(-1)!.text;
      return text.slice(0, text.length - chat.hidden());
    };

    it('shows the answer one word at a time, until the end', async () => {
      const sent = chat.send('fuite');
      http.expectOne('/api/chat').flush(FUITE);
      await sent;
      expect(shown()).toBe('');
      vi.advanceTimersByTime(120);
      expect(shown()).toBe('Il vous');
      vi.advanceTimersByTime(1000);
      expect(shown()).toBe(FUITE.text);
    });

    it('shows a new question at once, even when the answer before is not finished', async () => {
      const first = chat.send('fuite');
      http.expectOne('/api/chat').flush(FUITE);
      await first;
      const second = chat.send('et le prix ?');
      expect(shown()).toBe('et le prix ?');
      http.expectOne('/api/chat').flush(FUITE);
      await second;
    });
  });

  describe('hard', () => {
    it('sends only one question at a time', async () => {
      const first = chat.send('fuite');
      expect(await chat.send('fuite encore')).toBeNull();
      http.expectOne('/api/chat').flush(FUITE);
      await first;
      expect(chat.messages().filter((m) => m.from === 'me')).toHaveLength(1);
    });

    it('says so when the server fails, and works again after', async () => {
      const first = chat.send('fuite');
      http.expectOne('/api/chat').flush('down', { status: 502, statusText: 'Bad Gateway' });
      expect(await first).toBeNull();
      expect(chat.messages().at(-1)?.text).toContain('Je n’ai pas pu répondre');
      expect(chat.busy()).toBe(false);
      const second = chat.send('fuite');
      http.expectOne('/api/chat').flush(FUITE);
      expect(await second).toEqual(FUITE);
    });

    it('cuts a message that is longer than the 400 characters the API accepts', async () => {
      const sent = chat.send('a'.repeat(500));
      const call = http.expectOne('/api/chat');
      expect(call.request.body.question).toHaveLength(400);
      call.flush(FUITE);
      await sent;
    });
  });
});
