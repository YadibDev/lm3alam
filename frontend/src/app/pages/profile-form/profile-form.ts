import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';

import { AuthService } from '../../auth/auth.service';
import { nextParams, safeNext } from '../../auth/next';
import { moroccanDigits, spacedPhone } from '../../auth/phone';
import { Language, language, LANGUAGE_NAMES, setLanguage, texts } from '../../texts/texts';

function nameValidator(control: AbstractControl<string>): ValidationErrors | null {
  return control.value.trim().length >= 2 ? null : { name: true };
}

function phoneValidator(control: AbstractControl<string>): ValidationErrors | null {
  return moroccanDigits(control.value) ? null : { phone: true };
}

/** The name and the phone of the signed-in user. Nothing here is verified yet. */
@Component({
  selector: 'app-profile-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule],
  styleUrl: './profile-form.css',
  templateUrl: './profile-form.html',
})
export class ProfileForm {
  readonly withLanguage = input(false);
  readonly submitLabel = input.required<string>();
  readonly saved = output<void>();

  protected readonly t = texts;
  protected readonly languages: readonly Language[] = ['fr', 'ar'];
  protected readonly names = LANGUAGE_NAMES;
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  private readonly user = this.auth.currentUser();
  readonly form = new FormGroup({
    fullName: new FormControl(this.user?.full_name ?? '', {
      nonNullable: true,
      validators: nameValidator,
    }),
    phone: new FormControl(spacedPhone(moroccanDigits(this.user?.phone ?? '') ?? ''), {
      nonNullable: true,
      validators: phoneValidator,
    }),
    language: new FormControl<Language>(language(), { nonNullable: true }),
  });

  constructor() {
    // The page speaks the chosen language at once.
    this.form.controls.language.valueChanges.pipe(takeUntilDestroyed()).subscribe(setLanguage);
  }

  showError(field: 'fullName' | 'phone'): boolean {
    const control = this.form.controls[field];
    return control.invalid && control.touched;
  }

  formatPhone(): void {
    const phone = this.form.controls.phone;
    const digits = moroccanDigits(phone.value);
    if (digits) phone.setValue(spacedPhone(digits));
  }

  save(): void {
    if (this.saving()) return;
    this.form.markAllAsTouched();
    const { fullName, phone, language } = this.form.getRawValue();
    const digits = moroccanDigits(phone);
    if (this.form.invalid || !digits) {
      const first = this.form.controls.fullName.invalid ? 'full-name' : 'phone';
      this.host.nativeElement.querySelector<HTMLInputElement>(`#${first}`)?.focus();
      return;
    }

    this.saving.set(true);
    this.error.set(null);
    this.auth
      .saveProfile({ full_name: fullName.trim(), phone: `+212${digits}`, language })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.saved.emit();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          const status = error instanceof HttpErrorResponse ? error.status : 0;
          if (status === 401) return this.signInAgain();
          this.error.set(status === 422 ? texts.welcome.refused : texts.welcome.failed);
        },
      });
  }

  /** The session ended: sign in, then come back to this page (or to the page the form leads to). */
  private signInAgain(): void {
    const next = this.withLanguage()
      ? safeNext(this.route.snapshot.queryParamMap.get('next'))
      : this.router.url;
    this.auth.forget();
    void this.router.navigate(['/login'], { queryParams: nextParams(next) });
  }
}
