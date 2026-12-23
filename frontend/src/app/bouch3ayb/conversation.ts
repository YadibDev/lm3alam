import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { language } from '../texts/texts';
import { ChatAnswer, ChatApi } from './chat-api';
import { words } from './words';

export interface Message {
  from: 'me' | 'bot';
  text: string;
  source?: string | null;
}

/** The limit checked by the API. */
export const MAX_LENGTH = 400;
const TIMEOUT_MS = 15_000;
/** Time between two words of an answer. */
const WORD_MS = 60;

/** The conversation lives here, not in the popup, so closing the popup does not lose it. */
@Injectable({ providedIn: 'root' })
export class Conversation {
  private readonly api = inject(ChatApi);
  private topic: string | null = null;
  private writing?: ReturnType<typeof setInterval>;

  readonly isOpen = signal(false);
  /** The page has its own Bouch3ayb and buttons to talk to him: the fixed icon goes away. */
  readonly onPage = signal(false);
  readonly busy = signal(false);
  readonly messages = signal<Message[]>([]);
  readonly suggestions = signal<string[]>([]);
  /** Letters of the last message not shown yet: an answer appears word by word. */
  readonly hidden = signal(0);

  /** Returns the answer, or null when nothing was sent or the server failed. */
  async send(text: string): Promise<ChatAnswer | null> {
    const question = text.trim().slice(0, MAX_LENGTH);
    if (!question || this.busy()) return null;
    this.busy.set(true);
    this.suggestions.set([]);
    this.add({ from: 'me', text: question });
    try {
      const answer = await firstValueFrom(
        this.api.ask(question, this.topic, language()).pipe(timeout(TIMEOUT_MS)),
      );
      this.topic = answer.topic;
      this.add({ from: 'bot', text: answer.text, source: answer.source });
      this.suggestions.set(answer.suggestions);
      return answer;
    } catch (error) {
      const tooMany = error instanceof HttpErrorResponse && error.status === 429;
      this.add({ from: 'bot', text: tooMany ? words().tooMany : words().failed });
      return null;
    } finally {
      this.busy.set(false);
    }
  }

  private add(message: Message): void {
    clearInterval(this.writing);
    this.hidden.set(0);
    if (message.from === 'bot') this.write(message.text);
    this.messages.update((all) => [...all, message]);
  }

  private write(text: string): void {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const words = text.match(/\s*\S+/g) ?? [];
    this.hidden.set(text.length);
    const next = () => {
      const word = words.shift() ?? '';
      this.hidden.update((left) => (words.length ? left - word.length : 0));
      if (!words.length) clearInterval(this.writing);
    };
    this.writing = setInterval(next, WORD_MS);
  }
}
