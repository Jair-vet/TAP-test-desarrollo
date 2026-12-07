import { animate, style, transition, trigger } from '@angular/animations';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Toast, ToastKind, ToastService } from '../../core/ui/toast.service';
import { IconComponent } from './icon.component';

interface KindStyle {
  icon: string;
  /** Color del ícono y de la barra de tiempo. */
  accent: string;
  /** Fondo del círculo del ícono. */
  halo: string;
  bar: string;
}

const KINDS: Record<ToastKind, KindStyle> = {
  success: { icon: 'circle-check', accent: 'text-emerald-600 dark:text-emerald-400', halo: 'bg-emerald-100 dark:bg-emerald-400/15', bar: 'bg-emerald-500' },
  error: { icon: 'circle-x', accent: 'text-red-600 dark:text-red-400', halo: 'bg-red-100 dark:bg-red-400/15', bar: 'bg-red-500' },
  warning: { icon: 'triangle-exclamation-point', accent: 'text-amber-600 dark:text-amber-400', halo: 'bg-amber-100 dark:bg-amber-400/15', bar: 'bg-amber-500' },
  info: { icon: 'info', accent: 'text-sky-600 dark:text-sky-400', halo: 'bg-sky-100 dark:bg-sky-400/15', bar: 'bg-sky-500' },
};

/**
 * Pila de notificaciones (esquina inferior derecha).
 * Cada una: ícono por tipo, título, detalle, código del registro, miniatura,
 * botón de acción y una barra que muestra cuánto falta para cerrarse
 * (se pausa con el mouse encima o con el foco del teclado).
 */
@Component({
  selector: 'app-toast-stack',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  animations: [
    trigger('toast', [
      transition(':enter', [
        style({ opacity: 0, transform: 'translateY(16px) scale(0.96)' }),
        animate('360ms cubic-bezier(0.16, 1, 0.3, 1)', style({ opacity: 1, transform: 'none' })),
      ]),
      transition(':leave', [animate('200ms ease-in', style({ opacity: 0, transform: 'translateX(32px) scale(0.98)' }))]),
    ]),
  ],
  styles: `
    @keyframes toast-countdown { from { transform: scaleX(1); } to { transform: scaleX(0); } }
    .countdown { transform-origin: left; animation: toast-countdown linear forwards; }
    @media (prefers-reduced-motion: reduce) { .countdown { animation: none; } }
  `,
  template: `
    <div class="pointer-events-none fixed bottom-4 right-4 z-[1100] flex w-[calc(100vw-2rem)] max-w-[23rem] flex-col gap-2.5" aria-live="polite" role="status">
      @for (t of toast.toasts(); track t.id) {
        @let k = kinds[t.kind];
        <div @toast class="pointer-events-auto relative overflow-hidden rounded-2xl border border-zinc-200/80 bg-white/95 shadow-xl shadow-zinc-900/10 backdrop-blur-xl
            dark:border-white/[0.08] dark:bg-ink-800/95 dark:shadow-black/50"
          (mouseenter)="toast.pause(t.id)" (mouseleave)="toast.resume(t.id)"
          (focusin)="toast.pause(t.id)" (focusout)="toast.resume(t.id)">
          <div class="flex items-start gap-3 p-3.5 pr-3">
            @if (t.image) {
              <div class="relative shrink-0">
                <img [src]="t.image" alt="" class="h-11 w-11 object-cover ring-1 ring-zinc-200 dark:ring-white/10"
                  [class]="t.imageShape === 'circle' ? 'rounded-full' : 'rounded-xl'" />
                <span class="absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full bg-white ring-2 ring-white dark:bg-ink-800 dark:ring-ink-800">
                  <app-icon [name]="k.icon" [size]="16" [class]="k.accent" />
                </span>
              </div>
            } @else {
              <span class="grid h-11 w-11 shrink-0 place-items-center rounded-full" [class]="k.halo">
                <app-icon [name]="k.icon" [size]="20" [class]="k.accent" />
              </span>
            }

            <div class="min-w-0 flex-1 pt-0.5">
              <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                <p class="text-sm font-semibold text-zinc-900 dark:text-white">{{ t.title }}</p>
                @if (t.code) { <span class="code-chip !text-[10px]">{{ t.code }}</span> }
              </div>
              @if (t.message) { <p class="mt-0.5 break-words text-[13px] leading-snug text-zinc-600 dark:text-zinc-400">{{ t.message }}</p> }
              @if (t.action) {
                <button type="button" class="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline dark:text-brand-400"
                  (click)="run(t)">
                  {{ t.action.label }} <app-icon name="arrow-right" [size]="13" />
                </button>
              }
            </div>

            <button type="button" class="rounded-lg p-1 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-white/[0.06] dark:hover:text-white"
              (click)="toast.dismiss(t.id)" aria-label="Cerrar notificación">
              <app-icon name="x" [size]="15" />
            </button>
          </div>

          <!-- Tiempo restante -->
          <span class="countdown absolute inset-x-0 bottom-0 h-[3px] opacity-70" [class]="k.bar"
            [style.animation-duration.ms]="t.duration" [style.animation-play-state]="t.paused ? 'paused' : 'running'"></span>
        </div>
      }
    </div>
  `,
})
export class ToastStackComponent {
  protected readonly toast = inject(ToastService);
  protected readonly kinds = KINDS;

  protected run(t: Toast): void {
    t.action?.run();
    this.toast.dismiss(t.id);
  }
}
