import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, ElementRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';

import { AuthFrame } from '../../auth-frame/auth-frame';
import { AuthService } from '../../auth/auth.service';
import { nextParams, safeNext } from '../../auth/next';
import { moroccanDigits, spacedPhone } from '../../auth/phone';
import { Avatar } from '../../base/icons';
import { Language, language, LANGUAGE_NAMES, setLanguage, texts } from '../../texts/texts';

function nameValidator(control: AbstractControl<string>): ValidationErrors | null {
  return control.value.trim().length >= 2 ? null : { name: true };
}

function phoneValidator(control: AbstractControl<string>): ValidationErrors | null {
  return moroccanDigits(control.value) ? null : { phone: true };
}

/** Shown once, after the first Google sign-in. Nothing here is verified yet. */
@Component({
  selector: 'app-welcome',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AuthFrame, Avatar, ReactiveFormsModule],
  styleUrl: './welcome.css',
  templateUrl: './welcome.html',
})
export class Welcome {
  protected readonly t = texts;
  protected readonly languages: readonly Language[] = ['fr', 'ar'];
  protected readonly names = LANGUAGE_NAMES;
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly next = safeNext(inject(ActivatedRoute).snapshot.queryParamMap.get('next'));

  readonly user = this.auth.currentUser;
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  readonly form = new FormGroup({
    fullName: new FormControl(this.user()?.full_name ?? '', {
      nonNullable: true,
      validators: nameValidator,
    }),
    phone: new FormControl('', { nonNullable: true, validators: phoneValidator }),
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
        next: () => void this.router.navigateByUrl(this.next, { replaceUrl: true }),
        error: (error: unknown) => {
          this.saving.set(false);
          const status = error instanceof HttpErrorResponse ? error.status : 0;
          if (status === 401) {
            this.auth.forget();
            void this.router.navigate(['/login'], { queryParams: nextParams(this.next) });
            return;
          }
          this.error.set(status === 422 ? texts.welcome.refused : texts.welcome.failed);
        },
      });
  }
}
