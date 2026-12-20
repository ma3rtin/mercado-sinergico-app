import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { NgIconsModule } from '@ng-icons/core';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { AdministrarProductosComponent } from './administrar-producto';
import { ProductosService } from '@app/services/producto/producto.service';
import { ToastService } from '@app/services/toast/toast.service';
import { TipoPaquete } from '@app/models/Enums';

describe('AdministrarProductosComponent (paginación server-side)', () => {
  let component: AdministrarProductosComponent;
  let fixture: ComponentFixture<AdministrarProductosComponent>;
  let mockProductosService: any;

  beforeEach(async () => {
    mockProductosService = {
      getProductosPaginados: vi.fn().mockReturnValue(
        of({
          productos: [
            {
              id_producto: 1,
              nombre: 'Yerba Orgánica',
              precio: 2500,
              marca_id: 1,
              categoria_id: 1,
              tipo: TipoPaquete.SINERGICO,
              imagenes: [],
            },
          ],
          total: 30,
        })
      ),
    };

    await TestBed.configureTestingModule({
      imports: [AdministrarProductosComponent, NgIconsModule.withIcons({})],
      providers: [
        { provide: ProductosService, useValue: mockProductosService },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } },
        { provide: Router, useValue: { navigate: vi.fn() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AdministrarProductosComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
    fixture.destroy();
  });

  it('pide página 1 al backend con ordenEstricto y ordenamiento mapeado', () => {
    expect(mockProductosService.getProductosPaginados).toHaveBeenCalledWith(
      1,
      10,
      { name: undefined, ordenamiento: 'a-z', ordenEstricto: true },
      false
    );
    expect(component.totalProductos()).toBe(30);
  });

  it('re-pide al cambiar ordenamiento y vuelve a página 1', () => {
    component.onPageChange(3);
    mockProductosService.getProductosPaginados.mockClear();

    component.onSortChange('stock-asc');

    expect(component.currentPage()).toBe(1);
    expect(mockProductosService.getProductosPaginados).toHaveBeenCalledWith(
      1,
      10,
      { name: undefined, ordenamiento: 'stock-asc', ordenEstricto: true },
      false
    );
  });

  it('re-pide al buscar con debounce de 300ms', async () => {
    vi.useFakeTimers();
    mockProductosService.getProductosPaginados.mockClear();

    component.onSearchInput('termo');
    await vi.advanceTimersByTimeAsync(300);

    expect(mockProductosService.getProductosPaginados).toHaveBeenCalledWith(
      1,
      10,
      { name: 'termo', ordenamiento: 'a-z', ordenEstricto: true },
      false
    );
  });
});
