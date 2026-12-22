import {
  Component,
  ElementRef,
  afterNextRender,
  afterRenderEffect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { Conversation, MAX_LENGTH } from './conversation';
import { Model3d } from './model3d';
import { words } from './words';

/** The chat popup: a written conversation. */
@Component({
  selector: 'app-chat-panel',
  imports: [Model3d],
  templateUrl: './chat-panel.html',
  styleUrls: ['./base.css', './chat-panel.css'],
  host: { role: 'dialog', 'aria-labelledby': 'b3who' },
})
export class ChatPanel {
  protected readonly chat = inject(Conversation);
  readonly touch = input(false);
  readonly closed = output();

  protected readonly words = words;
  protected readonly maxLength = MAX_LENGTH;
  private readonly log = viewChild<ElementRef<HTMLElement>>('log');
  private readonly box = viewChild<ElementRef<HTMLTextAreaElement>>('box');
  private readonly closeButton = viewChild.required<ElementRef<HTMLButtonElement>>('closeButton');

  constructor() {
    afterNextRender(() => {
      if (this.touch()) this.closeButton().nativeElement.focus();
      else this.box()?.nativeElement.focus();
    });
    afterRenderEffect(() => {
      const log = this.log()?.nativeElement;
      this.chat.busy();
      this.chat.hidden();
      if (log && this.chat.messages().length) log.scrollTop = log.scrollHeight;
    });
  }

  /** The button that was pressed goes away, so the focus must go somewhere useful. */
  protected send(question: string): void {
    void this.chat.send(question);
    (this.touch() ? this.log() : this.box())?.nativeElement.focus();
  }

  protected submit(box: HTMLTextAreaElement): void {
    if (this.chat.busy()) return;
    void this.chat.send(box.value);
    box.value = '';
  }

  protected onEnter(event: Event): void {
    const key = event as KeyboardEvent;
    if (key.shiftKey || key.isComposing) return;
    key.preventDefault();
    this.submit(key.target as HTMLTextAreaElement);
  }
}
