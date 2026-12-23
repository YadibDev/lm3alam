import { Component, computed, ElementRef, input, signal, viewChild } from '@angular/core';

import { MediaImg } from '../base/media-img';
import { MediaItem } from '../base/types';
import { words } from './words';

@Component({
  selector: 'app-photo-gallery',
  imports: [MediaImg],
  template: `
    <section class="gallery" [attr.aria-label]="words().photoViewer">
      <div class="thumbnails">
        @for (photo of photos(); track photo.id; let i = $index) {
          <button
            type="button"
            class="photo-button"
            [attr.aria-label]="words().inspectPhoto(i + 1, photos().length)"
            (click)="openPhoto(i)"
          >
            <app-media-img class="thumbnail" [url]="photo.url" [alt]="words().photo" />
          </button>
        }
      </div>
    </section>

    <dialog
      #dialog
      class="photo-viewer"
      aria-labelledby="photo-viewer-title"
      (close)="photoViewerClosed()"
    >
      @if (selectedPhoto(); as photo) {
        <div class="viewer">
          <header class="viewer-header">
            <h2 id="photo-viewer-title">{{ words().photoViewer }}</h2>
            <span aria-live="polite">{{ photoPosition() }}</span>
            <button
              type="button"
              class="viewer-close"
              [attr.aria-label]="words().closePhoto"
              (click)="closePhoto()"
            >
              ×
            </button>
          </header>
          <app-media-img
            class="viewer-photo"
            [url]="photo.url"
            [alt]="words().photo"
            fit="contain"
          />
          @if (photos().length > 1) {
            <nav class="viewer-controls" [attr.aria-label]="words().photoViewer">
              <button type="button" (click)="movePhoto(-1)">
                <span aria-hidden="true">‹</span>{{ words().previousPhoto }}
              </button>
              <button type="button" (click)="movePhoto(1)">
                {{ words().nextPhoto }}<span aria-hidden="true">›</span>
              </button>
            </nav>
          }
        </div>
      }
    </dialog>
  `,
  styles: `
    :host {
      display: block;
    }
    .gallery {
      padding: 0 var(--side) 8px;
    }
    .thumbnails {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 104px), 1fr));
      gap: 8px;
    }
    .photo-button {
      min-width: 0;
      padding: 0;
      overflow: hidden;
      aspect-ratio: 4 / 3;
      border: 0;
      border-radius: var(--radius);
      background: var(--strip);
      cursor: zoom-in;
    }
    .photo-button:focus-visible,
    .viewer-close:focus-visible,
    .viewer-controls button:focus-visible {
      outline: 3px solid var(--ink);
      outline-offset: 2px;
    }
    .thumbnail {
      width: 100%;
      height: 100%;
      border-radius: 0;
    }
    .photo-viewer {
      width: min(96vw, 1280px);
      max-width: none;
      max-height: 96dvh;
      padding: 12px;
      border: 0;
      border-radius: var(--radius);
      background: var(--white);
      color: var(--ink);
    }
    .photo-viewer::backdrop {
      background: rgb(7 12 27 / 82%);
    }
    .viewer {
      display: grid;
      gap: 12px;
      min-width: 0;
    }
    .viewer-header {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .viewer-header h2 {
      flex: 1;
      font-size: 16px;
      line-height: 22px;
      font-weight: 600;
    }
    .viewer-header span {
      flex-shrink: 0;
      color: var(--muted);
      font-size: 14px;
    }
    .viewer-close {
      display: grid;
      flex: 0 0 44px;
      place-items: center;
      width: 44px;
      height: 44px;
      border: 0;
      border-radius: 50%;
      background: var(--strip);
      font-size: 30px;
      line-height: 1;
    }
    .viewer-photo {
      width: 100%;
      height: min(72dvh, 760px);
      border-radius: 12px;
      background: #111827;
    }
    .viewer-controls {
      display: flex;
      gap: 8px;
    }
    .viewer-controls button {
      display: flex;
      flex: 1 1 0;
      align-items: center;
      justify-content: center;
      gap: 8px;
      min-width: 0;
      min-height: 44px;
      padding: 6px 10px;
      border: 1px solid var(--line);
      border-radius: var(--radius);
      background: var(--white);
      font-size: 14px;
      font-weight: 600;
    }
    @media (max-width: 480px) {
      .photo-viewer {
        width: calc(100vw - 20px);
        padding: 10px;
      }
      .viewer-photo {
        height: min(68dvh, 620px);
      }
    }
  `,
})
export class PhotoGallery {
  readonly photos = input.required<MediaItem[]>();

  protected readonly words = words;
  protected readonly viewingPhoto = signal<number | null>(null);
  protected readonly selectedPhoto = computed(() => {
    const index = this.viewingPhoto();
    return index === null ? null : (this.photos()[index] ?? null);
  });
  protected readonly photoPosition = computed(() => {
    const index = this.viewingPhoto();
    return index === null ? '' : words().photoPosition(index + 1, this.photos().length);
  });

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected openPhoto(index: number): void {
    if (!this.photos()[index]) return;
    this.viewingPhoto.set(index);
    this.dialog().nativeElement.showModal();
  }

  protected closePhoto(): void {
    this.dialog().nativeElement.close();
  }

  protected movePhoto(direction: -1 | 1): void {
    const count = this.photos().length;
    if (count < 2) return;
    this.viewingPhoto.update((index) =>
      index === null ? null : (index + direction + count) % count,
    );
  }

  protected photoViewerClosed(): void {
    this.viewingPhoto.set(null);
  }
}
