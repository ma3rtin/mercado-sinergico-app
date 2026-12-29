import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { NgIconsModule } from '@ng-icons/core';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdministrarPublicacionDetalleComponent } from './administrar-publicacion-detalle';
import { PaquetePublicadoService } from '@app/services/paquete/paquete-publicado.service';
import { ToastService } from '@app/services/toast/toast.service';
import { PaquetePublicado } from '@app/models/PaquetesInterfaces/PaquetePublicado';

const paqueteMock: PaquetePublicado = {
  id_paquete_publicado: 42,
  estado: { id_estado_paquete_publicado: 3, nombre: 'Confirmado' },
  pedidos: [],
} as unknown as PaquetePublicado;

describe('AdministrarPublicacionDetalleComponent — descarga de reportes Excel', () => {
  let toast: {
    success: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
    info: ReturnType<typeof vi.fn>;
    warning: ReturnType<typeof vi.fn>;
  };
  let exportarFabrica: ReturnType<typeof vi.fn>;
  let exportarLogistica: ReturnType<typeof vi.fn>;
  let createObjectURLSpy: ReturnType<typeof vi.fn>;
  let revokeObjectURLSpy: ReturnType<typeof vi.fn>;
  let anchorClickSpy: ReturnType<typeof vi.spyOn>;

  const montar = (paquete: PaquetePublicado | null = paqueteMock) => {
    const paqueteServiceMock: Partial<PaquetePublicadoService> = {
      getPaqueteById: () => of(paquete as PaquetePublicado),
      exportarFabrica: exportarFabrica as unknown as PaquetePublicadoService['exportarFabrica'],
      exportarLogistica: exportarLogistica as unknown as PaquetePublicadoService['exportarLogistica'],
    };

    TestBed.configureTestingModule({
      imports: [AdministrarPublicacionDetalleComponent, NgIconsModule.withIcons({})],
      providers: [
        { provide: Router, useValue: { navigate: vi.fn() } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '42' } } } },
        { provide: PaquetePublicadoService, useValue: paqueteServiceMock },
        { provide: ToastService, useValue: toast },
      ],
    });

    const fixture = TestBed.createComponent(AdministrarPublicacionDetalleComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  };

  beforeEach(() => {
    TestBed.resetTestingModule();
    toast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() };
    exportarFabrica = vi.fn(() => of(new Blob(['xlsx-fabrica'])));
    exportarLogistica = vi.fn(() => of(new Blob(['xlsx-logistica'])));
    createObjectURLSpy = vi.fn(() => 'blob:mock-url');
    revokeObjectURLSpy = vi.fn();
    Object.defineProperty(window.URL, 'createObjectURL', { value: createObjectURLSpy, configurable: true, writable: true });
    Object.defineProperty(window.URL, 'revokeObjectURL', { value: revokeObjectURLSpy, configurable: true, writable: true });
    anchorClickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  });

  afterEach(() => {
    anchorClickSpy.mockRestore();
  });

  describe('descargarParteProveedor', () => {
    it('descarga el Excel desde exportarFabrica del backend admin y muestra éxito', () => {
      const component = montar();
      const createElementSpy = vi.spyOn(document, 'createElement');

      component.descargarParteProveedor();

      expect(exportarFabrica).toHaveBeenCalledWith(42);
      expect(createObjectURLSpy).toHaveBeenCalledTimes(1);
      const anchor = createElementSpy.mock.results.find(r => r.value?.tagName === 'A')?.value as HTMLAnchorElement;
      expect(anchor.download).toBe('reporte_proveedor_42.xlsx');
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:mock-url');
      expect(toast.success).toHaveBeenCalledWith('Reporte de proveedor descargado');
      createElementSpy.mockRestore();
    });

    it('muestra error y no descarga archivo si falla exportarFabrica', () => {
      exportarFabrica.mockReturnValueOnce(throwError(() => new Error('500')));
      const component = montar();

      component.descargarParteProveedor();

      expect(exportarFabrica).toHaveBeenCalledWith(42);
      expect(anchorClickSpy).not.toHaveBeenCalled();
      expect(toast.error).toHaveBeenCalledWith('Error al descargar el reporte del proveedor.');
    });

    it('no llama al servicio si el paquete no tiene id', () => {
      const component = montar(null);

      component.descargarParteProveedor();

      expect(exportarFabrica).not.toHaveBeenCalled();
    });
  });

  describe('descargarParteLogistica', () => {
    it('descarga el Excel desde exportarLogistica del backend admin y muestra éxito', () => {
      const component = montar();
      const createElementSpy = vi.spyOn(document, 'createElement');

      component.descargarParteLogistica();

      expect(exportarLogistica).toHaveBeenCalledWith(42);
      expect(createObjectURLSpy).toHaveBeenCalledTimes(1);
      const anchor = createElementSpy.mock.results.find(r => r.value?.tagName === 'A')?.value as HTMLAnchorElement;
      expect(anchor.download).toBe('hoja_de_ruta_42.xlsx');
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:mock-url');
      expect(toast.success).toHaveBeenCalledWith('Reporte de logística descargado');
      createElementSpy.mockRestore();
    });

    it('muestra error y no descarga archivo si falla exportarLogistica', () => {
      exportarLogistica.mockReturnValueOnce(throwError(() => new Error('500')));
      const component = montar();

      component.descargarParteLogistica();

      expect(exportarLogistica).toHaveBeenCalledWith(42);
      expect(anchorClickSpy).not.toHaveBeenCalled();
      expect(toast.error).toHaveBeenCalledWith('Error al descargar la hoja de ruta.');
    });

    it('no llama al servicio si el paquete no tiene id', () => {
      const component = montar(null);

      component.descargarParteLogistica();

      expect(exportarLogistica).not.toHaveBeenCalled();
    });
  });
});
