import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ToastService } from './toast.service';

describe('ToastService', () => {
  let toast: ToastService;

  beforeEach(() => (toast = TestBed.inject(ToastService)));

  it('agrega notificaciones y las retira solas', fakeAsync(() => {
    toast.success('Guardado', 'PRD-000001');
    expect(toast.toasts().length).toBe(1);
    tick(5000);
    expect(toast.toasts().length).toBe(0);
  }));

  it('guarda el código, la imagen y la acción del registro', fakeAsync(() => {
    const run = jasmine.createSpy('run');
    toast.success('Producto creado', 'Casco', { code: 'PRD-000045', image: '/foto.webp', action: { label: 'Ver', run } });

    const [t] = toast.toasts();
    expect(t).toEqual(jasmine.objectContaining({ kind: 'success', code: 'PRD-000045', image: '/foto.webp', duration: 5000 }));
    t.action?.run();
    expect(run).toHaveBeenCalled();
    tick(5000);
  }));

  it('mantiene como máximo 4 visibles (las más viejas salen primero)', fakeAsync(() => {
    ['a', 'b', 'c', 'd', 'e'].forEach((t) => toast.info(t));
    expect(toast.toasts().map((t) => t.title)).toEqual(['b', 'c', 'd', 'e']);
    tick(5000);
  }));

  it('con el mouse encima se pausa y luego continúa', fakeAsync(() => {
    toast.success('Guardado');
    const id = toast.toasts()[0].id;

    tick(2000);
    toast.pause(id);
    expect(toast.toasts()[0].paused).toBeTrue();
    tick(10000);
    expect(toast.toasts().length).toBe(1); // no se cerró mientras estaba en pausa

    toast.resume(id);
    expect(toast.toasts()[0].paused).toBeFalse();
    tick(3000);
    expect(toast.toasts().length).toBe(0);
  }));

  it('los errores duran más y se pueden cerrar manualmente', fakeAsync(() => {
    toast.error('Falló');
    expect(toast.toasts()[0].duration).toBe(7000);
    toast.dismiss(toast.toasts()[0].id);
    expect(toast.toasts().length).toBe(0);
    tick(7000);
  }));
});
