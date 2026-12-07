import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { IconComponent } from './icon.component';

/** Formatos y tamaño que acepta el backend (igual que sus reglas de validación). */
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

/**
 * Selector de imagen reutilizable (foto de usuario, foto de producto).
 *
 *  - Arrastrar o elegir archivo, con vista previa inmediata.
 *  - **Cambiar**: elige otra imagen en cualquier momento.
 *  - **Quitar**: descarta la imagen nueva (vuelve a la actual) o, si `removable`,
 *    marca la imagen actual para quitarse al guardar (con "Deshacer").
 *  - Valida tipo y tamaño en el navegador antes de subir (el servidor vuelve a validar).
 *
 * El formulario escucha `fileChange` (archivo nuevo o null), `removeChange`
 * (quitar la actual) y `errorChange` (mensaje de validación o null).
 */
@Component({
  selector: 'app-image-picker',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col gap-4 rounded-2xl border-2 border-dashed p-4 transition-all duration-200 sm:flex-row sm:items-center"
      [class]="dragging()
        ? 'border-brand-500 bg-brand-50 dark:bg-brand-400/10'
        : invalid() ? 'border-red-300 dark:border-red-500/40' : 'border-zinc-300 dark:border-white/10'"
      (dragover)="$event.preventDefault(); dragging.set(true)" (dragleave)="dragging.set(false)" (drop)="onDrop($event)">

      <button type="button" class="relative shrink-0 self-center outline-none" (click)="openPicker()" [attr.aria-label]="shown() ? 'Cambiar imagen' : 'Elegir imagen'">
        @if (shown(); as url) {
          <img [src]="url" alt="Vista previa" class="h-24 w-24 object-cover ring-4 ring-brand-400/30 animate-scale-in"
            [class]="shape() === 'circle' ? 'rounded-full' : 'rounded-2xl'" />
          @if (state() === 'new') {
            <span class="absolute -right-1 -top-1 rounded-full bg-brand-400 px-2 py-0.5 text-[10px] font-bold uppercase text-ink-950 shadow">Nueva</span>
          }
        } @else {
          <div class="grid h-24 w-24 place-items-center bg-zinc-100 text-zinc-400 transition-colors hover:text-brand-600 dark:bg-white/5"
            [class]="shape() === 'circle' ? 'rounded-full' : 'rounded-2xl'">
            <app-icon [name]="state() === 'removed' ? 'image-off' : 'camera'" [size]="28" />
          </div>
        }
      </button>

      <div class="min-w-0 flex-1 text-sm">
        @switch (state()) {
          @case ('new') {
            <p class="truncate font-semibold text-zinc-800 dark:text-zinc-100" [title]="fileName()">{{ fileName() }}</p>
            <p class="mt-0.5 text-xs text-zinc-500">{{ fileSize() }} · se guardará al confirmar</p>
          }
          @case ('current') {
            <p class="font-semibold text-zinc-800 dark:text-zinc-100">Imagen actual</p>
            <p class="mt-0.5 text-xs text-zinc-500">{{ hint() }}</p>
          }
          @case ('removed') {
            <p class="font-semibold text-red-600 dark:text-red-400">La imagen se quitará al guardar</p>
            <p class="mt-0.5 text-xs text-zinc-500">Puedes deshacerlo o elegir otra imagen.</p>
          }
          @default {
            <p class="font-semibold text-zinc-800 dark:text-zinc-100">
              <button type="button" class="text-brand-700 hover:underline dark:text-brand-400" (click)="openPicker()">Elige una imagen</button> o arrástrala aquí
            </p>
            <p class="mt-0.5 text-xs text-zinc-500">JPG, PNG o WebP · máximo 2 MB. Se recorta y optimiza automáticamente.</p>
          }
        }

        <div class="mt-3 flex flex-wrap gap-2">
          @if (state() !== 'empty') {
            <button type="button" class="btn btn-outline btn-sm" (click)="openPicker()">
              <app-icon name="refresh-cw" [size]="14" /> {{ state() === 'removed' ? 'Elegir otra' : 'Cambiar' }}
            </button>
          }
          @if (state() === 'new') {
            <button type="button" class="btn btn-ghost btn-sm text-red-600 dark:text-red-400" (click)="discardNew()">
              <app-icon name="x" [size]="14" /> {{ currentUrl() && !removed() ? 'Quitar (volver a la actual)' : 'Quitar' }}
            </button>
          }
          @if (state() === 'current' && removable()) {
            <button type="button" class="btn btn-ghost btn-sm text-red-600 dark:text-red-400" (click)="removeCurrent()">
              <app-icon name="trash-2" [size]="14" /> Quitar imagen
            </button>
          }
          @if (state() === 'removed') {
            <button type="button" class="btn btn-ghost btn-sm" (click)="undoRemove()">
              <app-icon name="undo-2" [size]="14" /> Deshacer
            </button>
          }
        </div>
      </div>

      <input #fileInput type="file" class="sr-only" [accept]="accept" (change)="onFileSelected($event)" tabindex="-1" aria-hidden="true" />
    </div>
  `,
})
export class ImagePickerComponent {
  /** URL de la imagen guardada (al editar). */
  readonly currentUrl = input<string | null>(null);
  /** ¿Se puede quedar sin imagen? (productos: sí; usuarios: no, la foto es obligatoria). */
  readonly removable = input(false);
  readonly shape = input<'circle' | 'square'>('circle');
  readonly invalid = input(false);
  readonly hint = input('Puedes cambiarla por otra cuando quieras.');

  readonly fileChange = output<File | null>();
  readonly removeChange = output<boolean>();
  readonly errorChange = output<string | null>();

  protected readonly accept = IMAGE_TYPES.join(',');
  protected readonly dragging = signal(false);
  protected readonly removed = signal(false);
  private readonly file = signal<File | null>(null);
  private readonly blobUrl = signal<string | null>(null);
  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('fileInput');

  /** Estado visible: imagen nueva, la actual, quitada o vacío. */
  protected readonly state = computed<'new' | 'current' | 'removed' | 'empty'>(() => {
    if (this.file()) return 'new';
    if (this.currentUrl() && this.removed()) return 'removed';
    if (this.currentUrl()) return 'current';
    return 'empty';
  });
  protected readonly shown = computed(() => {
    const state = this.state();
    return state === 'new' ? this.blobUrl() : state === 'current' ? this.currentUrl() : null;
  });
  protected readonly fileName = computed(() => this.file()?.name ?? '');
  protected readonly fileSize = computed(() => {
    const bytes = this.file()?.size ?? 0;
    return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.revoke());
  }

  openPicker(): void {
    this.fileInput().nativeElement.click();
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // permite volver a elegir el mismo archivo después de "Quitar"
    if (file) this.select(file);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) this.select(file);
  }

  /** Descarta la imagen nueva: vuelve a la actual (o a vacío). */
  discardNew(): void {
    this.revoke();
    this.file.set(null);
    this.fileChange.emit(null);
    this.errorChange.emit(null);
  }

  removeCurrent(): void {
    this.removed.set(true);
    this.removeChange.emit(true);
  }

  undoRemove(): void {
    this.removed.set(false);
    this.removeChange.emit(false);
  }

  private select(file: File): void {
    if (!IMAGE_TYPES.includes(file.type)) {
      this.errorChange.emit('Formato no permitido. Usa JPG, PNG o WebP.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      this.errorChange.emit('La imagen pesa más de 2 MB.');
      return;
    }
    this.revoke();
    this.file.set(file);
    this.blobUrl.set(URL.createObjectURL(file));
    if (this.removed()) {
      this.removed.set(false);
      this.removeChange.emit(false);
    }
    this.fileChange.emit(file);
    this.errorChange.emit(null);
  }

  private revoke(): void {
    const url = this.blobUrl();
    if (url) URL.revokeObjectURL(url);
    this.blobUrl.set(null);
  }
}
