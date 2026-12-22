import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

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

  ask(question: string, topic: string | null): Observable<ChatAnswer> {
    return this.http.post<ChatAnswer>('/api/chat', { question, topic });
  }
}
