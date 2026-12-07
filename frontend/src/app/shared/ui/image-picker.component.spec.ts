import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideLucideIcons } from '@lucide/angular';
import { APP_ICONS } from '../../app.icons';
import { ImagePickerComponent } from './image-picker.component';

const png = (name = 'foto.png', bytes = 1000) => new File([new Uint8Array(bytes)], name, { type: 'image/png' });

/** Selector de imagen: elegir, cambiar, quitar la nueva, quitar la actual y deshacer. */
describe('ImagePickerComponent', () => {
  let fixture: ComponentFixture<ImagePickerComponent>;
  let picker: ImagePickerComponent;
  let files: (File | null)[];
  let removals: boolean[];
  let errors: (string | null)[];

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const select = (file: File) => {
    const input = (fixture.nativeElement as HTMLElement).querySelector('input[type=file]') as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [ImagePickerComponent], providers: [provideLucideIcons(...APP_ICONS)] });
    fixture = TestBed.createComponent(ImagePickerComponent);
    picker = fixture.componentInstance;
    files = [];
    removals = [];
    errors = [];
    picker.fileChange.subscribe((f) => files.push(f));
    picker.removeChange.subscribe((r) => removals.push(r));
    picker.errorChange.subscribe((e) => errors.push(e));
  });

  it('sin imagen invita a elegir una', () => {
    fixture.detectChanges();
    expect(text()).toContain('Elige una imagen');
  });

  it('al elegir muestra la nueva y permite quitarla (vuelve a la actual)', () => {
    fixture.componentRef.setInput('currentUrl', '/actual.webp');
    fixture.detectChanges();
    expect(text()).toContain('Imagen actual');

    select(png('nueva.png'));
    expect(files).toEqual([jasmine.any(File)]);
    expect(text()).toContain('nueva.png');
    expect(text()).toContain('Quitar (volver a la actual)');

    picker.discardNew();
    fixture.detectChanges();
    expect(files[files.length - 1]).toBeNull();
    expect(text()).toContain('Imagen actual');
  });

  it('rechaza formatos y tamaños no permitidos sin cambiar la imagen', () => {
    fixture.detectChanges();
    select(new File(['x'], 'doc.pdf', { type: 'application/pdf' }));
    select(png('enorme.png', 3 * 1024 * 1024));

    expect(files).toEqual([]);
    expect(errors).toEqual(['Formato no permitido. Usa JPG, PNG o WebP.', 'La imagen pesa más de 2 MB.']);
  });

  it('si es removible, quita la imagen actual y se puede deshacer', () => {
    fixture.componentRef.setInput('currentUrl', '/actual.webp');
    fixture.componentRef.setInput('removable', true);
    fixture.detectChanges();

    picker.removeCurrent();
    fixture.detectChanges();
    expect(text()).toContain('La imagen se quitará al guardar');

    picker.undoRemove();
    fixture.detectChanges();
    expect(removals).toEqual([true, false]);
    expect(text()).toContain('Imagen actual');
  });

  it('si NO es removible (foto obligatoria) no ofrece quitar la actual', () => {
    fixture.componentRef.setInput('currentUrl', '/actual.webp');
    fixture.detectChanges();
    expect(text()).not.toContain('Quitar imagen');
  });
});
