import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { language } from '../texts/texts';
import { ChatPanel } from './chat-panel';
import { Conversation } from './conversation';
import { Model3d } from './model3d';
import { words } from './words';

interface Point {
  x: number;
  y: number;
}

const ICON = { width: 96, height: 106 };
const PANEL = { width: 400, height: 600 };
const EDGE = 16;
const GAP = 12;
const QUIET_MS = 5000;
const SAVED_AS = 'bouch3ayb-place';
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-24, 0],
  ArrowRight: [24, 0],
  ArrowUp: [0, -24],
  ArrowDown: [0, 24],
};
const limit = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/**
 * The place is kept as 0..1 across the window, so it survives a resize. x goes the way the page is
 * read: 1 is the right in French and the left in Arabic.
 */
function savedPlace(): Point {
  try {
    const p = JSON.parse(localStorage.getItem(SAVED_AS) ?? '');
    if (p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1) return p;
  } catch {
    // Nothing saved yet, or storage is blocked.
  }
  return { x: 1, y: 1 };
}

/** The fixed icon. It opens the chat on click, and moves only when the user drags it. */
@Component({
  selector: 'app-bouch3ayb',
  imports: [ChatPanel, Model3d],
  templateUrl: './bouch3ayb.html',
  styleUrls: ['./base.css', './bouch3ayb.css'],
  host: {
    '(window:resize)': 'measure()',
    '(document:keydown.escape)': 'close()',
    '(document:pointerdown)': "touch = $event.pointerType === 'touch'; true",
  },
})
export class Bouch3ayb {
  protected readonly chat = inject(Conversation);
  private readonly icon = viewChild.required<ElementRef<HTMLButtonElement>>('icon');
  private readonly model = viewChild.required(Model3d);

  private readonly place = signal(savedPlace());
  private readonly page = signal({ width: 0, height: 0 });
  private grabbed: { pointer: Point; icon: Point } | null = null;
  private wasDragged = false;
  /** On touch screens we do not pop up the keyboard. */
  protected touch = false;

  protected readonly words = words;

  protected readonly dragging = signal(false);
  protected readonly hovered = signal(false);
  /** The tape comes out only while the mouse is over the icon. */
  protected readonly tapeOut = computed(
    () => this.hovered() && !this.dragging() && !this.chat.isOpen(),
  );

  private readonly room = computed(() => ({
    width: Math.max(1, this.page().width - ICON.width - 2 * EDGE),
    height: Math.max(1, this.page().height - ICON.height - 2 * EDGE),
  }));
  protected readonly at = computed<Point>(() => ({
    x: EDGE + this.fromLeft(this.place().x) * this.room().width,
    y: EDGE + this.place().y * this.room().height,
  }));
  protected readonly onLeft = computed(() => this.at().x + ICON.width / 2 < this.page().width / 2);

  /** Above the icon, else below it, else beside it. */
  protected readonly panelAt = computed<Point>(() => {
    const icon = this.at();
    const page = this.page();
    const height = Math.min(PANEL.height, page.height - 2 * EDGE);
    let x = this.onLeft() ? icon.x : icon.x + ICON.width - PANEL.width;
    let y: number;
    if (icon.y - GAP - height >= EDGE) y = icon.y - GAP - height;
    else if (icon.y + ICON.height + GAP + height <= page.height - EDGE)
      y = icon.y + ICON.height + GAP;
    else {
      x = this.onLeft() ? icon.x + ICON.width + GAP : icon.x - GAP - PANEL.width;
      y = icon.y + ICON.height - height;
    }
    return {
      x: limit(x, EDGE, Math.max(EDGE, page.width - PANEL.width - EDGE)),
      y: limit(y, EDGE, Math.max(EDGE, page.height - height - EDGE)),
    };
  });

  /** 3D once somebody comes to the icon; on a computer also when the page has nothing else to do. */
  protected readonly solid = signal(false);

  constructor() {
    this.measure();
    effect(() => {
      if (this.hovered() || this.chat.isOpen()) this.solid.set(true);
    });
    if (window.matchMedia?.('(hover: hover) and (min-width: 1024px)').matches) {
      const timer = setTimeout(() => this.solid.set(true), QUIET_MS);
      inject(DestroyRef).onDestroy(() => clearTimeout(timer));
    }
  }

  /** Turns "from the start of the line" into "from the left", and back. */
  private fromLeft(x: number): number {
    return language() === 'ar' ? 1 - x : x;
  }

  protected measure(): void {
    this.page.set({
      width: document.documentElement.clientWidth || innerWidth,
      height: innerHeight,
    });
  }

  protected toggle(): void {
    if (this.wasDragged) {
      this.wasDragged = false;
      return;
    }
    if (this.chat.isOpen()) this.close();
    else this.chat.isOpen.set(true);
  }

  protected close(): void {
    if (!this.chat.isOpen()) return;
    this.chat.isOpen.set(false);
    this.icon().nativeElement.focus({ preventScroll: true });
  }

  protected grab(event: PointerEvent): void {
    if (event.button) return;
    this.wasDragged = false;
    this.grabbed = { pointer: { x: event.clientX, y: event.clientY }, icon: this.at() };
    this.icon().nativeElement.setPointerCapture(event.pointerId);
  }

  protected drag(event: PointerEvent): void {
    if (!this.grabbed) return;
    const dx = event.clientX - this.grabbed.pointer.x;
    const dy = event.clientY - this.grabbed.pointer.y;
    if (!this.dragging() && Math.hypot(dx, dy) < 6) return; // a small shake is still a click
    this.dragging.set(true);
    this.wasDragged = true;
    this.model().swing(limit(-event.movementX * 0.05, -0.5, 0.5));
    this.moveTo(this.grabbed.icon.x + dx, this.grabbed.icon.y + dy);
  }

  protected drop(): void {
    if (this.dragging()) this.save();
    this.grabbed = null;
    this.dragging.set(false);
  }

  protected moveByKey(event: KeyboardEvent): void {
    this.wasDragged = false;
    const step = ARROWS[event.key];
    if (!step) return;
    event.preventDefault();
    this.moveTo(this.at().x + step[0], this.at().y + step[1]);
    this.save();
  }

  private moveTo(x: number, y: number): void {
    this.place.set({
      x: this.fromLeft(limit((x - EDGE) / this.room().width, 0, 1)),
      y: limit((y - EDGE) / this.room().height, 0, 1),
    });
  }

  private save(): void {
    try {
      localStorage.setItem(SAVED_AS, JSON.stringify(this.place()));
    } catch {
      // Storage is blocked: the place is simply not remembered.
    }
  }
}
