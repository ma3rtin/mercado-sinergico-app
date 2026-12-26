import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { provideIcons } from '@ng-icons/core';
import Swal from 'sweetalert2';
import { MisPedidosComponent } from './mis-pedidos';
import { PedidoService } from '@app/services/pedido/pedido.service';
import { ToastService } from '@app/services/toast/toast.service';
import { UsuarioService } from '@app/services/usuario/usuario.service';
import { TipoPaquete } from '@app/models/Enums';
import { CODIGO_PERFIL_INCOMPLETO } from '@app/shared/utils/perfil-incompleto-alert';

describe('MisPedidosComponent', () => {
  let component: MisPedidosComponent;
  let pedidoService: {
    getPedidos: ReturnType<typeof vi.fn>;
    confirmarReserva: ReturnType<typeof vi.fn>;
    iniciarCheckout: ReturnType<typeof vi.fn>;
  };
  let toast: {
    success: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
  };
  let router: { navigate: ReturnType<typeof vi.fn> };
  let usuarioService: {
    perfilUsuario: ReturnType<typeof vi.fn>;
    perfilCompleto: ReturnType<typeof vi.fn>;
    camposFaltantesPerfil: ReturnType<typeof vi.fn>;
    getPerfil: ReturnType<typeof vi.fn>;
  };

  const pedido = (tipo: TipoPaquete) => ({
    id_pedido: 5,
    estado: { nombre: 'Pendiente' },
    paquetePublicado: { tipo }
  }) as any;

  beforeEach(() => {
    pedidoService = {
      getPedidos: vi.fn().mockReturnValue(of([])),
      confirmarReserva: vi.fn().mockReturnValue(of({})),
      iniciarCheckout: vi.fn().mockReturnValue(of({}))
    };
    toast = { success: vi.fn(), error: vi.fn() };
    router = { navigate: vi.fn() };
    usuarioService = {
      perfilUsuario: vi.fn().mockReturnValue({ id: 1 }),
      perfilCompleto: vi.fn().mockReturnValue(true),
      camposFaltantesPerfil: vi.fn().mockReturnValue([]),
      getPerfil: vi.fn().mockReturnValue(of({ id: 1 }))
    };

    TestBed.configureTestingModule({
      imports: [MisPedidosComponent],
      providers: [
        { provide: PedidoService, useValue: pedidoService },
        { provide: UsuarioService, useValue: usuarioService },
        { provide: ToastService, useValue: toast },
        { provide: Router, useValue: router },
        provideIcons({})
      ]
    });
    component = TestBed.createComponent(MisPedidosComponent).componentInstance;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('finalizarCompra', () => {
    it('un enérgico confirma la reserva sin pasar por Mercado Pago', () => {
      component.finalizarCompra(pedido(TipoPaquete.ENERGICO));

      expect(pedidoService.confirmarReserva).toHaveBeenCalledWith(5);
      expect(pedidoService.iniciarCheckout).not.toHaveBeenCalled();
    });

    it('un sinérgico inicia el checkout de Mercado Pago', () => {
      component.finalizarCompra(pedido(TipoPaquete.SINERGICO));

      expect(pedidoService.iniciarCheckout).toHaveBeenCalledWith(5);
      expect(pedidoService.confirmarReserva).not.toHaveBeenCalled();
    });

    it('traduce PERFIL_INCOMPLETO al aviso de completar perfil al confirmar reserva', () => {
      const fireSpy = vi
        .spyOn(Swal, 'fire')
        .mockResolvedValue({ isConfirmed: false } as any);
      pedidoService.confirmarReserva.mockReturnValue(
        throwError(() => ({ status: 422, error: { code: CODIGO_PERFIL_INCOMPLETO } }))
      );

      component.finalizarCompra(pedido(TipoPaquete.ENERGICO));

      expect(fireSpy).toHaveBeenCalledWith(
        expect.objectContaining({ title: '¡Faltan datos obligatorios!' })
      );
      expect(toast.error).not.toHaveBeenCalled();
    });

    it('muestra el aviso al instante indicando los campos faltantes sin llamar al backend si el perfil precargado está incompleto', () => {
      const fireSpy = vi
        .spyOn(Swal, 'fire')
        .mockResolvedValue({ isConfirmed: false } as any);
      usuarioService.perfilCompleto.mockReturnValue(false);
      usuarioService.camposFaltantesPerfil.mockReturnValue(['teléfono']);

      component.finalizarCompra(pedido(TipoPaquete.SINERGICO));

      expect(fireSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          title: '¡Faltan datos obligatorios!',
          html: expect.stringContaining('teléfono'),
        })
      );
      expect(pedidoService.iniciarCheckout).not.toHaveBeenCalled();
      expect(pedidoService.confirmarReserva).not.toHaveBeenCalled();
    });

    it('traduce PERFIL_INCOMPLETO al aviso de completar perfil y resincroniza el perfil al iniciar checkout', () => {
      const fireSpy = vi
        .spyOn(Swal, 'fire')
        .mockResolvedValue({ isConfirmed: false } as any);
      pedidoService.iniciarCheckout.mockReturnValue(
        throwError(() => ({ status: 422, error: { code: CODIGO_PERFIL_INCOMPLETO } }))
      );

      component.finalizarCompra(pedido(TipoPaquete.SINERGICO));

      expect(fireSpy).toHaveBeenCalledWith(
        expect.objectContaining({ title: '¡Faltan datos obligatorios!' })
      );
      expect(usuarioService.getPerfil).toHaveBeenCalledTimes(1);
      expect(toast.error).not.toHaveBeenCalled();
    });
  });

  describe('escape HTML en confirmaciones (T-017.2)', () => {
    it('escapa etiquetas HTML en el nombre del producto al confirmar eliminación del último ítem', () => {
      const fireSpy = vi
        .spyOn(Swal, 'fire')
        .mockResolvedValue({ isConfirmed: false } as any);

      const productoMalicioso = {
        id_detalle: 1,
        nombre: '<img src=x onerror="alert(1)">',
      } as any;
      const pedidoConUnProducto = {
        id_pedido: 10,
        productosSeleccionados: [productoMalicioso],
        paquetePublicado: { id_paquete_publicado: 3, tipo: TipoPaquete.SINERGICO },
      } as any;

      component.eliminarProducto(pedidoConUnProducto, productoMalicioso);

      const call = fireSpy.mock.calls[0][0] as { html?: string };
      expect(call.html).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
      expect(call.html).not.toContain('<img');
    });

    it('escapa etiquetas HTML en el nombre del paquete al solicitar reembolso o cancelar reserva', () => {
      const fireSpy = vi
        .spyOn(Swal, 'fire')
        .mockResolvedValue({ isConfirmed: false } as any);

      const pedidoMalicioso = {
        id_pedido: 11,
        paquetePublicado: {
          tipo: TipoPaquete.SINERGICO,
          paqueteBase: { nombre: '<script>alert("xss")</script>' },
        },
      } as any;

      component.solicitarReembolso(pedidoMalicioso);

      const call = fireSpy.mock.calls[0][0] as { html?: string };
      expect(call.html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
      expect(call.html).not.toContain('<script>');
    });
  });
});
