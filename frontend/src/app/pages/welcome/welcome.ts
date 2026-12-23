import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { Router } from '@angular/router';
import { AuthFrame } from '../../auth-frame/auth-frame';
import { AuthService, Language } from '../../auth/auth.service';
import { moroccanDigits, spacedPhone } from '../../auth/phone';

function nameValidator(control: AbstractControl<string>): ValidationErrors | null {
  return control.value.trim().length >= 2 ? null : { name: true };
}

function phoneValidator(control: AbstractControl<string>): ValidationErrors | null {
  return moroccanDigits(control.value) ? null : { phone: true };
}

/** Shown once, after the first Google sign-in. Nothing here is verified yet. */
@Component({
  imports: [AuthFrame, ReactiveFormsModule],
  selector: 'app-welcome',
  styleUrl: './welcome.css',
  templateUrl: './welcome.html',
})
export class Welcome {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly user = this.auth.currentUser;
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  readonly form = new FormGroup({
    fullName: new FormControl(this.user()?.full_name ?? this.user()?.name ?? '', {
      nonNullable: true,
      validators: nameValidator,
    }),
    phone: new FormControl('', { nonNullable: true, validators: phoneValidator }),
    language: new FormControl<Language>(this.user()?.language ?? 'fr', { nonNullable: true }),
  });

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
        next: () => void this.router.navigateByUrl('/account'),
        error: (error: unknown) => {
          this.saving.set(false);
          this.error.set(
            error instanceof HttpErrorResponse && error.status === 422
              ? 'Vérifiez votre nom et votre numéro.'
              : 'Votre profil n’a pas été enregistré. Réessayez.',
          );
        },
      });
  }
}
