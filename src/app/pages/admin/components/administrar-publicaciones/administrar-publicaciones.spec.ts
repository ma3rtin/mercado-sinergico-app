import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { NgIconsModule } from '@ng-icons/core';
import { BehaviorSubject, of } from 'rxjs';
import { vi } from 'vitest';
import { AdministrarPublicacionesComponent } from './administrar-publicaciones';
import { PaquetePublicadoService } from '@app/services/paquete/paquete-publicado.service';
import { ToastService } from '@app/services/toast/toast.service';

describe('AdministrarPublicacionesComponent (paginación server-side)', () => {
  let component: AdministrarPublicacionesComponent;
  let fixture: ComponentFixture<AdministrarPublicacionesComponent>;
  let mockPaqueteService: any;
  let queryParamMap$: BehaviorSubject<any>;

  beforeEach(async () => {
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));
    mockPaqueteService = {
      getPaquetesAdminPaginados: vi.fn().mockReturnValue(
        of({
          paquetes: [
            {
              id_paquete_publicado: 10,
              nombre: 'Pub 10',
              paqueteBase: { id_paquete_base: 1, nombre: 'Base 1' },
              estado: { id_estado: 1, nombre: 'Activo' },
              cant_productos: 10,
              cant_productos_reservados: 2,
              fecha_fin: new Date(Date.now() + 86400000),
            },
          ],
          total: 22,
        })
      ),
      getPaqueteByIdAdmin: vi.fn().mockReturnValue(
        of({
          id_paquete_publicado: 99,
          nombre: 'Pub Destacada',
          paqueteBase: { id_paquete_base: 9, nombre: 'Base Destacada' },
          estado: { id_estado: 2, nombre: 'Completo' },
          cant_productos: 10,
          cant_productos_reservados: 10,
          fecha_fin: new Date(),
        })
      ),
    };

    await TestBed.configureTestingModule({
      imports: [AdministrarPublicacionesComponent, NgIconsModule.withIcons({})],
      providers: [
        { provide: PaquetePublicadoService, useValue: mockPaqueteService },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } },
        { provide: Router, useValue: { navigate: vi.fn() } },
        { provide: ActivatedRoute, useValue: { queryParamMap: queryParamMap$.asObservable() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AdministrarPublicacionesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
    fixture.destroy();
  });

  it('usa getPaquetesAdminPaginados en la carga inicial y al filtrar por estado', () => {
    expect(mockPaqueteService.getPaquetesAdminPaginados).toHaveBeenCalledWith(
      1,
      10,
      { search: undefined, estado: undefined },
      false,
      true
    );
    expect(component.totalPaquetes()).toBe(22);

    component.onPageChange(2);
    mockPaqueteService.getPaquetesAdminPaginados.mockClear();

    component.setEstadoFiltro('completo');
    expect(component.currentPage()).toBe(1);
    expect(mockPaqueteService.getPaquetesAdminPaginados).toHaveBeenCalledWith(
      1,
      10,
      { search: undefined, estado: 'completo' },
      false,
      true
    );
  });

  it('si ?highlight=ID no está en la página actual, lo carga por ID y lo muestra fijado arriba', () => {
    queryParamMap$.next(convertToParamMap({ highlight: '99' }));
    fixture.detectChanges();

    expect(mockPaqueteService.getPaqueteByIdAdmin).toHaveBeenCalledWith(99);
    expect(component.paquetesVisibles()[0].id_paquete_publicado).toBe(99);

    component.clearHighlight();
    expect(component.paquetesVisibles().map((p) => p.id_paquete_publicado)).toEqual([10]);
  });
});
