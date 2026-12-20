import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { PaginationComponent } from './paginacion';

describe('PaginationComponent', () => {
  let component: PaginationComponent;
  let fixture: ComponentFixture<PaginationComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PaginationComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(PaginationComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('totalItems', 100);
    fixture.componentRef.setInput('currentPage', 1);
    fixture.componentRef.setInput('itemsPerPage', 10);
    fixture.detectChanges();
  });

  it('debería crearse', () => {
    expect(component).toBeTruthy();
  });

  it('genera claves únicas cuando hay elipsis a ambos lados (sin colisión de track)', () => {
    fixture.componentRef.setInput('totalItems', 200);
    fixture.componentRef.setInput('itemsPerPage', 10);
    fixture.componentRef.setInput('currentPage', 10);
    fixture.componentRef.setInput('responsive', false);
    fixture.componentRef.setInput('maxSize', 5);
    fixture.detectChanges();

    const items = component.getPageNumbers();
    const keys = items.map((i) => i.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain('ellipsis-left');
    expect(keys).toContain('ellipsis-right');
  });

  it('muestra la página 100 como botón real y no como elipsis', () => {
    fixture.componentRef.setInput('totalItems', 1000);
    fixture.componentRef.setInput('itemsPerPage', 10);
    fixture.componentRef.setInput('currentPage', 100);
    fixture.componentRef.setInput('responsive', false);
    fixture.detectChanges();

    const items = component.getPageNumbers();
    const page100 = items.find((i) => i.kind === 'page' && i.page === 100);
    expect(page100).toBeDefined();

    const btn100 = fixture.nativeElement.querySelector('button[aria-label="Página 100"]');
    expect(btn100).toBeTruthy();
    expect(btn100.textContent.trim()).toBe('100');
  });

  it('renderiza el selector de items por página cuando showItemsPerPage=true y emite cambio + reset a página 1', () => {
    const orden: string[] = [];
    component.itemsPerPageChange.subscribe((n) => orden.push(`limit:${n}`));
    component.pageChange.subscribe((p) => orden.push(`page:${p}`));

    fixture.componentRef.setInput('totalItems', 50);
    fixture.componentRef.setInput('itemsPerPage', 12);
    fixture.componentRef.setInput('currentPage', 2);
    fixture.componentRef.setInput('showItemsPerPage', true);
    fixture.componentRef.setInput('itemsPerPageOptions', [12, 24, 36]);
    fixture.detectChanges();

    const select: HTMLSelectElement | null = fixture.nativeElement.querySelector(
      'select[aria-label="Elementos por página"]'
    );
    expect(select).toBeTruthy();

    select!.value = '24';
    select!.dispatchEvent(new Event('change'));

    expect(orden).toEqual(['limit:24', 'page:1']);
  });

  it('mantiene visible el selector si el usuario eligió un límite mayor al total, para poder volver atrás', () => {
    fixture.componentRef.setInput('totalItems', 20);
    fixture.componentRef.setInput('itemsPerPage', 24);
    fixture.componentRef.setInput('currentPage', 1);
    fixture.componentRef.setInput('showItemsPerPage', true);
    fixture.componentRef.setInput('itemsPerPageOptions', [12, 24, 36]);
    fixture.detectChanges();

    expect(component.totalPages()).toBe(1);
    expect(component.showPageControls()).toBe(false);
    expect(component.showPerPageSelector()).toBe(true);
    expect(component.shouldShow()).toBe(true);
  });

  it('recalcula getMaxSizeResponsive al redimensionar la ventana', () => {
    const originalWidth = window.innerWidth;
    try {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 500 });
      window.dispatchEvent(new Event('resize'));
      expect(component.getMaxSizeResponsive()).toBe(3);

      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 800 });
      window.dispatchEvent(new Event('resize'));
      expect(component.getMaxSizeResponsive()).toBe(5);

      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1400 });
      window.dispatchEvent(new Event('resize'));
      expect(component.getMaxSizeResponsive()).toBe(7);
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalWidth });
      window.dispatchEvent(new Event('resize'));
    }
  });

  it('no emite pageChange si la página está fuera de rango o es la actual', () => {
    const spy = vi.fn();
    component.pageChange.subscribe(spy);

    component.onPageChanged(0);
    component.onPageChanged(1);
    component.onPageChanged(999);

    expect(spy).not.toHaveBeenCalled();
  });
});
