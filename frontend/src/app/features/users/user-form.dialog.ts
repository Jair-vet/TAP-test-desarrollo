import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { CountryCode } from 'libphonenumber-js/min';
import { FormErrorComponent } from '../../shared/ui/form-error.component';
import { IconComponent } from '../../shared/ui/icon.component';
import { ImagePickerComponent } from '../../shared/ui/image-picker.component';
import { ModalComponent, ModalFooterComponent } from '../../shared/ui/modal.component';
import { applyServerErrors } from '../../shared/utils/form-errors';
import { COUNTRIES, formatAsYouType, isValidPhone, splitE164, toE164 } from '../../shared/utils/phone';
import { UserDetail, UsersApi } from './users.api';
import { notBlank, personName, strictEmail } from '../../shared/utils/validators';

/**
 * Alta / edición de usuario.
 * Campos del examen: Nombre*, Foto de perfil*, Usuario (correo único)*,
 * Teléfono opcional con código de país. El código, la fecha y la contraseña
 * los genera el servidor (la contraseña llega por correo).
 */
@Component({
  selector: 'app-user-form-dialog',
  imports: [ReactiveFormsModule, ModalComponent, ModalFooterComponent, FormErrorComponent, IconComponent, ImagePickerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './user-form.dialog.html',
})
export class UserFormDialog {
  protected readonly ref = inject<DialogRef<UserDetail>>(DialogRef);
  protected readonly user = inject<UserDetail | null>(DIALOG_DATA);
  private readonly api = inject(UsersApi);

  protected readonly countries = COUNTRIES;
  protected readonly profiles = toSignal(this.api.profileOptions(), { initialValue: [] });
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private photoFile: File | null = null;

  private readonly initialPhone = splitE164(this.user?.phone ?? null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    name: [this.user?.name ?? '', [Validators.required, notBlank, Validators.minLength(3), Validators.maxLength(120), personName]],
    email: [this.user?.email ?? '', [Validators.required, strictEmail, Validators.maxLength(150)]],
    country: [this.initialPhone.country as CountryCode],
    phone: [this.initialPhone.national, [Validators.maxLength(25)]],
    photo: [this.user ? 'existing' : '', this.user ? [] : [Validators.required]],
    profile_ids: [this.user?.profiles.map((p) => p.id) ?? ([] as string[])],
  }, { validators: [(group: AbstractControl) => this.phoneValidator(group)] });

  /** Formatea el número mientras se escribe según el país elegido. */
  formatPhone(): void {
    const { phone, country } = this.form.getRawValue();
    const formatted = formatAsYouType(phone, country);
    if (formatted !== phone) this.form.controls.phone.setValue(formatted, { emitEvent: false });
  }

  /** Foto nueva elegida (o null si se quitó la nueva: en edición se conserva la actual). */
  onPhoto(file: File | null): void {
    const control = this.form.controls.photo;
    this.photoFile = file;
    control.markAsTouched();
    control.setValue(file ? file.name : this.user ? 'existing' : '');
  }

  /** Error de formato/tamaño detectado en el navegador. */
  onPhotoError(message: string | null): void {
    const control = this.form.controls.photo;
    control.markAsTouched();
    if (message) control.setErrors({ server: message });
    else control.updateValueAndValidity();
  }

  toggleProfile(id: string): void {
    const control = this.form.controls.profile_ids;
    const set = new Set(control.value);
    if (set.has(id)) set.delete(id);
    else set.add(id);
    control.setValue([...set]);
    control.markAsDirty();
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    const v = this.form.getRawValue();
    const input = {
      name: v.name.trim(),
      email: v.email.trim().toLowerCase(),
      phone: v.phone.trim() ? toE164(v.phone, v.country) : null,
      photo: this.photoFile,
      profile_ids: v.profile_ids,
    };
    const request$ = this.user ? this.api.update(this.user.id, input) : this.api.create(input);

    request$.subscribe({
      next: (saved) => this.ref.close(saved),
      error: (e: unknown) => {
        this.saving.set(false);
        this.error.set(applyServerErrors(this.form, e));
      },
    });
  }

  /** Teléfono opcional, pero si se escribe debe ser válido para el país. */
  private phoneValidator(group: AbstractControl): ValidationErrors | null {
    const phone = group.get('phone');
    const country = group.get('country')?.value as CountryCode;
    if (!phone || !phone.value) return null;
    const valid = isValidPhone(phone.value as string, country);
    if (!valid) phone.setErrors({ ...(phone.errors ?? {}), server: 'Número inválido para el país seleccionado.' });
    else if (phone.errors?.['server']) {
      const { server: _ignored, ...rest } = phone.errors;
      phone.setErrors(Object.keys(rest).length ? rest : null);
    }
    return null;
  }
}
