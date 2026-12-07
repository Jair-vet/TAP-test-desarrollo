import { ChangeDetectionStrategy, Component, effect, input, signal } from '@angular/core';
import { IconComponent } from './icon.component';

/**
 * Miniatura cuadrada de una imagen (p. ej. foto de producto). Si no hay imagen
 * o no carga, muestra un ícono en su lugar.
 */
@Component({
  selector: 'app-thumb',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-block shrink-0' },
  template: `
    @if (src() && !failed()) {
      <img [src]="src()" [alt]="alt()" loading="lazy" decoding="async" (error)="failed.set(true)"
        class="rounded-xl object-cover ring-1 ring-zinc-200 dark:ring-white/10"
        [style.width.px]="size()" [style.height.px]="size()" />
    } @else {
      <span class="grid place-items-center rounded-xl bg-zinc-100 text-zinc-400 ring-1 ring-zinc-200 dark:bg-white/[0.04] dark:text-zinc-500 dark:ring-white/10"
        [style.width.px]="size()" [style.height.px]="size()" aria-hidden="true">
        <app-icon [name]="icon()" [size]="Math.round(size() * 0.45)" />
      </span>
    }
  `,
})
export class ThumbComponent {
  readonly src = input<string | null>(null);
  readonly alt = input('');
  readonly size = input(40);
  readonly icon = input('package');
  protected readonly failed = signal(false);
  protected readonly Math = Math;

  constructor() {
    // Si cambia la imagen (p. ej. URL firmada nueva), se vuelve a intentar cargarla
    effect(() => {
      this.src();
      this.failed.set(false);
    });
  }
}
