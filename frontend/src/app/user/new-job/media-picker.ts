import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { Icon } from '../../base/icon';
import { preparePhoto } from '../../base/photos';
import { texts } from '../../texts/texts';

const VOICE_MAX_SECONDS = 60;
const VOICE_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];

/** "Montrez ou expliquez": up to 3 photos and one voice message of 60 s at most. */
@Component({
  selector: 'app-media-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <div class="tiles">
      @for (url of photoUrls(); track url; let i = $index) {
        <div class="tile photo">
          <img [src]="url" [alt]="t.newJob.photoAlt(i + 1)" />
          <button
            type="button"
            class="remove"
            [attr.aria-label]="t.newJob.removePhoto(i + 1)"
            (click)="removePhoto(i)"
          >
            <app-icon name="x" [size]="20" [stroke]="2.5" />
          </button>
        </div>
      }
      @if (photos().length < maxPhotos()) {
        <label class="tile add" [class.busy]="preparing()">
          <input
            #photoInput
            type="file"
            accept="image/*"
            multiple
            class="visually-hidden"
            (change)="addPhotos($event)"
          />
          <app-icon
            [name]="preparing() ? 'loader' : 'camera'"
            [size]="26"
            [class.spin]="preparing()"
          />
          <span>{{ t.newJob.photo }}</span>
        </label>
      }

      @switch (voiceState()) {
        @case ('recording') {
          <button type="button" class="tile add recording" (click)="stopRecording()">
            <app-icon name="square" [size]="24" />
            <span>{{ t.newJob.stop }}</span>
            <span class="num time" aria-live="off">{{ clock(elapsed()) }} / 1:00</span>
          </button>
        }
        @case ('ready') {
          <div class="tile voice">
            <button
              type="button"
              class="play"
              [attr.aria-label]="playing() ? t.newJob.pause : t.newJob.listen"
              (click)="togglePlay()"
            >
              <app-icon [name]="playing() ? 'pause' : 'play'" [size]="24" />
            </button>
            <span class="voice-text">{{ t.newJob.voice }}</span>
            <button
              type="button"
              class="remove"
              [attr.aria-label]="t.newJob.deleteVoice"
              (click)="deleteVoice()"
            >
              <app-icon name="trash" [size]="20" />
            </button>
          </div>
        }
        @default {
          <button
            type="button"
            class="tile add"
            [attr.aria-label]="t.newJob.record"
            (click)="startRecording()"
          >
            <app-icon name="mic" [size]="26" />
            <span>{{ t.newJob.voice }}</span>
          </button>
        }
      }
    </div>
    @if (message()) {
      <p class="message small red" role="alert">{{ message() }}</p>
    }
  `,
  styles: `
    .tiles {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
    }
    .tile {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      height: 92px;
      border-radius: 10px;
      font-size: 14px;
      line-height: 18px;
      font-weight: 600;
      text-align: center;
    }
    .add {
      border: 2px dashed var(--steel);
      background: transparent;
      cursor: pointer;
    }
    .add:hover {
      border-color: var(--blue);
      color: var(--blue);
    }
    .add:has(input:focus-visible) {
      outline: 3px solid var(--blue);
      outline-offset: 2px;
    }
    .recording {
      border-style: solid;
      border-color: var(--red);
      color: var(--red);
    }
    .time {
      font-size: 18px;
      line-height: 18px;
    }
    .photo {
      overflow: hidden;
      background: var(--strip);
    }
    .photo img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .remove {
      position: absolute;
      top: 4px;
      inset-inline-end: 4px;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 36px;
      height: 36px;
      border: 0;
      border-radius: 50%;
      background: var(--white);
      color: var(--ink);
    }
    .voice {
      border: 2px solid var(--blue);
      background: var(--blue-soft);
    }
    .play {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 44px;
      height: 44px;
      border: 0;
      border-radius: 50%;
      background: var(--blue);
      color: var(--white);
    }
    .voice-text {
      font-size: 13px;
    }
    .message {
      margin-top: 8px;
    }
    @media (min-width: 1024px) {
      .tile {
        height: 128px;
      }
    }
  `,
})
export class MediaPicker {
  readonly photos = input<File[]>([]);
  readonly voice = input<File | null>(null);
  readonly maxPhotos = input(3);
  readonly photosChange = output<File[]>();
  readonly voiceChange = output<File | null>();

  protected readonly t = texts;
  protected readonly preparing = signal(false);
  protected readonly message = signal<string | null>(null);
  protected readonly recording = signal(false);
  protected readonly elapsed = signal(0);
  protected readonly playing = signal(false);
  protected readonly voiceState = computed(() =>
    this.recording() ? 'recording' : this.voice() ? 'ready' : 'empty',
  );

  private readonly photoInput = viewChild<ElementRef<HTMLInputElement>>('photoInput');
  protected readonly photoUrls = signal<string[]>([]);
  private recorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private audio: HTMLAudioElement | null = null;
  private audioUrl: string | null = null;

  constructor() {
    // Small pictures of the chosen photos, freed when they change.
    effect((onCleanup) => {
      const urls = this.photos().map((file) => URL.createObjectURL(file));
      this.photoUrls.set(urls);
      onCleanup(() => urls.forEach((url) => URL.revokeObjectURL(url)));
    });
    effect(() => {
      this.voice(); // a new or deleted voice message stops the player
      this.stopPlayer();
    });
    inject(DestroyRef).onDestroy(() => {
      this.stopRecording(true);
      this.stopPlayer();
    });
  }

  protected clock(seconds: number): string {
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  protected async addPhotos(event: Event): Promise<void> {
    const field = event.target as HTMLInputElement;
    const chosen = Array.from(field.files ?? []);
    field.value = '';
    if (!chosen.length) return;
    this.message.set(null);
    const room = this.maxPhotos() - this.photos().length;
    if (chosen.length > room) this.message.set(texts.newJob.photosMax(this.maxPhotos()));
    this.preparing.set(true);
    const ready: File[] = [];
    try {
      for (const file of chosen.slice(0, room)) {
        try {
          ready.push(await preparePhoto(file));
        } catch {
          this.message.set(texts.newJob.photoFailed);
        }
      }
    } finally {
      this.preparing.set(false);
    }
    if (ready.length) this.photosChange.emit([...this.photos(), ...ready]);
  }

  protected removePhoto(index: number): void {
    this.photosChange.emit(this.photos().filter((_, i) => i !== index));
    queueMicrotask(() => this.photoInput()?.nativeElement.focus());
  }

  protected async startRecording(): Promise<void> {
    this.message.set(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      this.message.set(texts.newJob.micMissing);
      return;
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      this.message.set(texts.newJob.micRefused);
      return;
    }
    const type = VOICE_TYPES.find((candidate) => MediaRecorder.isTypeSupported(candidate));
    const recorder = new MediaRecorder(this.stream, type ? { mimeType: type } : undefined);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data);
    };
    recorder.onstop = () => {
      const mp4 = (recorder.mimeType || type || '').includes('mp4');
      const file = new File(chunks, mp4 ? 'voice.m4a' : 'voice.webm', {
        type: mp4 ? 'audio/mp4' : 'audio/webm',
      });
      if (file.size) this.voiceChange.emit(file);
    };
    this.recorder = recorder;
    recorder.start();
    this.recording.set(true);
    this.elapsed.set(0);
    const started = Date.now();
    this.timer = setInterval(() => {
      const seconds = Math.min(VOICE_MAX_SECONDS, Math.floor((Date.now() - started) / 1000));
      this.elapsed.set(seconds);
      if (seconds >= VOICE_MAX_SECONDS) this.stopRecording();
    }, 250);
  }

  protected stopRecording(dropIt = false): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.recorder && this.recorder.state !== 'inactive') {
      if (dropIt) this.recorder.onstop = null;
      this.recorder.stop();
    }
    this.recorder = null;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.recording.set(false);
  }

  protected togglePlay(): void {
    const voice = this.voice();
    if (!voice) return;
    if (this.playing()) {
      this.audio?.pause();
      this.playing.set(false);
      return;
    }
    if (!this.audio) {
      this.audioUrl = URL.createObjectURL(voice);
      this.audio = new Audio(this.audioUrl);
      this.audio.onended = () => this.playing.set(false);
    }
    void this.audio.play().then(
      () => this.playing.set(true),
      () => this.playing.set(false),
    );
  }

  protected deleteVoice(): void {
    this.voiceChange.emit(null);
  }

  private stopPlayer(): void {
    this.audio?.pause();
    this.audio = null;
    if (this.audioUrl) URL.revokeObjectURL(this.audioUrl);
    this.audioUrl = null;
    this.playing.set(false);
  }
}
