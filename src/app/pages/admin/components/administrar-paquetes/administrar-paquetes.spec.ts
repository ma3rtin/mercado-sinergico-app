import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { NgIconsModule } from '@ng-icons/core';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { AdministrarPaquetesComponent } from './administrar-paquetes';
import { PaqueteBaseService } from '@app/services/paquete/paquete-base.service';
import { ToastService } from '@app/services/toast/toast.service';
import { TipoPaquete } from '@app/models/Enums';

describe('AdministrarPaquetesComponent (paginación server-side)', () => {
  let component: AdministrarPaquetesComponent;
  let fixture: ComponentFixture<AdministrarPaquetesComponent>;
  let mockBaseService: any;

  beforeEach(async () => {
    mockBaseService = {
      getPaquetesPaginados: vi.fn().mockReturnValue(
        of({
          paquetes: [
            {
              id_paquete_base: 1,
              nombre: 'Combo Mate',
              descripcion: 'Yerba + termo',
              imagen_url: '',
              categoria_id: 1,
              tipo: TipoPaquete.SINERGICO,
            },
          ],
          total: 25,
        })
      ),
    };

    await TestBed.configureTestingModule({
      imports: [AdministrarPaquetesComponent, NgIconsModule.withIcons({})],
      providers: [
        { provide: PaqueteBaseService, useValue: mockBaseService },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } },
        { provide: Router, useValue: { navigate: vi.fn() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AdministrarPaquetesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
    fixture.destroy();
  });

  it('carga inicialmente 12 paquetes base por página (múltiplo de 3 columnas)', () => {
    expect(component.itemsPerPage()).toBe(12);
    expect(mockBaseService.getPaquetesPaginados).toHaveBeenCalledWith(
      1,
      12,
      { search: undefined },
      false
    );
    expect(component.totalPaquetes()).toBe(25);
  });

  it('busca en el servidor tras debounce de 300ms y resetea a página 1', async () => {
    vi.useFakeTimers();
    component.onPageChange(2);
    mockBaseService.getPaquetesPaginados.mockClear();

    component.onSearchInput('yerba');
    await vi.advanceTimersByTimeAsync(300);

    expect(component.currentPage()).toBe(1);
    expect(mockBaseService.getPaquetesPaginados).toHaveBeenCalledWith(
      1,
      12,
      { search: 'yerba' },
      false
    );
  });

  it('resetea a página 1 al activar archivados', () => {
    component.onPageChange(2);
    mockBaseService.getPaquetesPaginados.mockClear();

    component.toggleMostrarArchivados();

    expect(component.currentPage()).toBe(1);
    expect(mockBaseService.getPaquetesPaginados).toHaveBeenCalledWith(
      1,
      12,
      { search: undefined },
      true
    );
  });

  it('usa el placeholder válido cuando no hay imagen', () => {
    expect(component.getImagenUrl(undefined)).toBe('/assets/images/placeholder-product.png');
  });
});
