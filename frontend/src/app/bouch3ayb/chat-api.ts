import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Language } from '../texts/texts';

/** What POST /api/chat sends back (see backend/app/bouch3ayb/router.py). */
export interface ChatAnswer {
  text: string;
  lang: 'fr' | 'da' | 'ar';
  topic: string | null;
  source: string | null;
  suggestions: string[];
  refused: boolean;
}

@Injectable({ providedIn: 'root' })
export class ChatApi {
  private readonly http = inject(HttpClient);

  /** `site` is the language of the pages: in Arabic, Bouch3ayb always answers in Arabic. */
  ask(question: string, topic: string | null, site: Language): Observable<ChatAnswer> {
    return this.http.post<ChatAnswer>('/api/chat', { question, topic, site });
  }
}
