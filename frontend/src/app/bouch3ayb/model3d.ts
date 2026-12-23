import {
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import type { Model, Mood } from './model';

/** The person saves data, or the network is slow: the flat drawing is enough. */
function slowConnection(): boolean {
  const { connection } = navigator as {
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  return !!connection?.saveData || /2g|3g/.test(connection?.effectiveType ?? '');
}

/** Draws Bouch3ayb in 3D. Until it is ready, or without WebGL, it shows the flat drawing put inside it. */
@Component({
  selector: 'app-model3d',
  template: `
    <canvas #canvas [hidden]="!model()"></canvas>
    <span [hidden]="model()"><ng-content /></span>
  `,
  styles: `
    :host {
      display: grid;
      place-content: center;
      pointer-events: none;
    }
    canvas {
      display: block;
    }
    [hidden] {
      display: none;
    }
  `,
  host: { 'aria-hidden': 'true' },
})
export class Model3d {
  readonly width = input.required<number>();
  readonly height = input.required<number>();
  readonly scale = input.required<number>();
  readonly label = input('');
  readonly mood = input<Mood>('idle');
  readonly open = input(false);
  readonly side = input<1 | -1>(1);
  readonly shift = input(0);
  readonly visible = input(true);
  readonly calmFps = input(0);
  /** The 3D files are big (600 KB): they come only once this is true. */
  readonly load = input(true);

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  protected readonly model = signal<Model | null>(null);

  private gone = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.gone = true;
      this.model()?.dispose();
    });
    let asked = false;
    afterRenderEffect(() => {
      if (!this.load() || asked) return;
      asked = true;
      void this.create();
    });
    effect(() => this.model()?.size(this.width(), this.height(), this.scale()));
    effect(() => this.model()?.setSide(this.side()));
    effect(() => this.model()?.setLabel(this.label()));
    effect(() => {
      const model = this.model();
      if (!model) return;
      model.state = this.mood();
      model.open = this.open() ? 1 : 0;
      model.shift = this.shift();
      model.visible = this.visible();
      model.calmFps = this.calmFps();
    });
  }

  private async create(): Promise<void> {
    if (!('WebGL2RenderingContext' in window) || slowConnection()) return;
    try {
      const { createModel } = await import('./model');
      if (this.gone) return;
      this.model.set(
        createModel(this.canvas().nativeElement, {
          width: this.width(),
          height: this.height(),
          scale: this.scale(),
          label: this.label(),
        }),
      );
    } catch (error) {
      console.warn('Bouch3ayb stays flat: the 3D model did not load.', error);
    }
  }

  /** A small swing while the user drags it. */
  swing(amount: number): void {
    const model = this.model();
    if (model) model.swing = amount;
  }
}
