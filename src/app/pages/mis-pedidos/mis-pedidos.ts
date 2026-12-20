import {
  Component,
  OnInit,
  inject,
  signal,
  computed,
  DestroyRef,

} from '@angular/core';

import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import Swal from 'sweetalert2';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  esErrorPerfilIncompleto,
  mostrarAvisoPerfilIncompleto,
} from '@app/shared/utils/perfil-incompleto-alert';


// Models
import { Pedido } from '@app/models/PedidosInterfaces/Pedido';
import { ProductoEnPedido } from '@app/models/PedidosInterfaces/ProductoEnPedido';
import { TipoPaquete } from '@app/models/Enums';

// Services
import { PedidoService } from '@app/services/pedido/pedido.service';
import { ToastService } from '@app/services/toast/toast.service';
import { UsuarioService } from '@app/services/usuario/usuario.service';

// Shared components
import { PaqueteUsuarioCardComponent } from '@app/shared/paquete-usuario-card/paquete-usuario-card';
import { CatalogoWrapperComponent } from '@app/shared/catalogo-wrapper/catalogo-wrapper';


import { DelayedSkeleton } from '@app/shared/skeleton/delayed-skeleton';
import { ErrorState } from '@app/shared/error-state/error-state';

import { PaginationComponent } from '@app/shared/paginacion/paginacion';

// ------------------------------
// MODELOS INTERNOS
// ------------------------------

interface PedidoDelUsuario extends Pedido {
  expandido?: boolean;
  productosSeleccionados: ProductoEnPedido[];
  subtotal: number;
  total: number;
  descuento: number;
}

@Component({
  selector: 'app-mis-pedidos',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    PaqueteUsuarioCardComponent,
    CatalogoWrapperComponent,
    DelayedSkeleton,
    ErrorState,
    PaginationComponent
  ],
  templateUrl: './mis-pedidos.html'
})
export class MisPedidosComponent implements OnInit {

  // ------------------------------
  // INYECCIONES
  // ------------------------------
  private readonly pedidoService = inject(PedidoService);
  private readonly usuarioService = inject(UsuarioService);
  private toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  // ------------------------------
  // SIGNALS PRINCIPALES
  // ------------------------------
  pedidos = signal<PedidoDelUsuario[]>([]);
  isLoading = signal(true);
  errorMessage = signal('');
  terminoBusqueda = signal<string>('');
  estadoFiltro = signal<string>('Todos');

  // 📄 SIGNALS DE PAGINACIÓN
  paginaActual = signal<number>(1);
  itemsPorPagina = signal<number>(10);

  pedidosFiltrados = computed(() => {
    const lista = this.pedidos();
    const t = this.terminoBusqueda().toLowerCase();
    const estado = this.estadoFiltro();

    let filtrados = lista;

    // Filtro por estado
    if (estado !== 'Todos') {
      filtrados = filtrados.filter(p => p.estado?.nombre === estado);
    }

    // Filtro por texto
    if (t) {
      filtrados = filtrados.filter(p =>
        p.id_pedido?.toString().includes(t) ||
        p.estado?.nombre?.toLowerCase().includes(t) ||
        p.paquetePublicado?.paqueteBase?.nombre?.toLowerCase().includes(t)
      );
    }

    return filtrados;
  });

  pedidosPaginados = computed(() => {
    const page = this.paginaActual();
    const perPage = this.itemsPorPagina();
    const filtrados = this.pedidosFiltrados();

    const start = (page - 1) * perPage;
    return filtrados.slice(start, start + perPage);
  });

  totalItemsPaginacion = computed(() => this.pedidosFiltrados().length);

  cambiarBusqueda(texto: string) {
    this.terminoBusqueda.set(texto);
    this.paginaActual.set(1);
  }

  cambiarEstadoFiltro(estado: string) {
    this.estadoFiltro.set(estado);
    this.paginaActual.set(1);
  }

  onPageChange(page: number): void {
    this.paginaActual.set(page);
  }

  // ------------------------------
  // INIT
  // ------------------------------
  ngOnInit(): void {
    this.cargarPedidos();
  }

  // ------------------------------
  // CARGA PRINCIPAL
  // ------------------------------
  cargarPedidos(): void {
    this.isLoading.set(true);

    this.pedidoService.getPedidos()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: async pedidos => {
          const enriched = await Promise.all(pedidos.map(p => this.mapPedido(p)));

          this.pedidos.set(enriched);

          this.isLoading.set(false);
        },
        error: (error) => {

          if (error.name === 'TimeoutError') {
            this.errorMessage.set('El servidor no respondió a tiempo. Por favor, intentá de nuevo.');
          }
          else if (error.status === 0) {
            this.errorMessage.set('No se pudo conectar con el servidor. Verificá tu conexión.');
          }
          else if (error.status >= 500) {
            this.errorMessage.set('Error interno del servidor. Intentá más tarde.');
          }
          else {
            this.errorMessage.set('Ocurrió un error inesperado.');
          }

          this.isLoading.set(false);
        }
      });
  }

  // ------------------------------
  // MAPEO / NORMALIZACIÓN
  // ------------------------------
  private async mapPedido(p: Pedido): Promise<PedidoDelUsuario> {

    const productosSeleccionados: ProductoEnPedido[] =
      (p.detalles ?? [])
        .filter(x => x.producto)
        .map(x => ({
          id_detalle: x.id,
          id_producto: x.productoId,
          nombre: x.producto!.nombre,
          precio: x.precio_unitario,
          imagen_url: x.producto!.imagen_url,
          cantidad: x.cantidad,
          variante: x.variante ?? null
        }));

    const subtotal = this.calcularSubtotal(productosSeleccionados);
    const descuento = p.descuento_aplicado ?? 0;
    const total = p.monto_total ?? subtotal;

    return {
      ...p,
      expandido: false,
      productosSeleccionados,
      subtotal,
      total,
      descuento
    };
  }


  // ------------------------------
  // CÁLCULOS
  // ------------------------------
  private calcularSubtotal(productos: ProductoEnPedido[]): number {
    return productos.reduce((acc, p) => acc + p.precio * p.cantidad, 0);
  }

  private recalcularPedido(p: PedidoDelUsuario): void {
    p.subtotal = this.calcularSubtotal(p.productosSeleccionados);
    p.total = p.subtotal;
  }


  // ------------------------------
  // ACCIONES DE UI
  // ------------------------------
  toggleExpansion(pedido: PedidoDelUsuario): void {
    pedido.expandido = !pedido.expandido;
  }

  aumentarCantidad(pedido: PedidoDelUsuario, producto: ProductoEnPedido) {
    pedido.productosSeleccionados = pedido.productosSeleccionados.map(
      (p: ProductoEnPedido) =>
        p.id_detalle === producto.id_detalle
          ? { ...p, cantidad: p.cantidad + 1 }
          : p
    );

    this.recalcularPedido(pedido);

    const actualizado = pedido.productosSeleccionados.find(
      (x: ProductoEnPedido) => x.id_detalle === producto.id_detalle
    )!;

    this.pedidoService.actualizarCantidad(
      pedido.id_pedido!,
      actualizado.id_detalle,
      { cantidad: actualizado.cantidad }
    ).subscribe({
      error: () => {
        pedido.productosSeleccionados = pedido.productosSeleccionados.map(
          (p: ProductoEnPedido) =>
            p.id_detalle === producto.id_detalle
              ? { ...p, cantidad: producto.cantidad }
              : p
        );

        this.recalcularPedido(pedido);
        this.toast.error('No se pudo aumentar la cantidad.');
      }
    });
  }

  disminuirCantidad(pedido: PedidoDelUsuario, producto: ProductoEnPedido) {
    if (producto.cantidad <= 1) {
      return;
    }

    pedido.productosSeleccionados = pedido.productosSeleccionados.map(
      (p: ProductoEnPedido) =>
        p.id_detalle === producto.id_detalle
          ? { ...p, cantidad: p.cantidad - 1 }
          : p
    );

    this.recalcularPedido(pedido);

    const actualizado = pedido.productosSeleccionados.find(
      (x: ProductoEnPedido) => x.id_detalle === producto.id_detalle
    )!;

    this.pedidoService.actualizarCantidad(
      pedido.id_pedido!,
      actualizado.id_detalle,
      { cantidad: actualizado.cantidad }
    ).subscribe({
      error: () => {
        pedido.productosSeleccionados = pedido.productosSeleccionados.map(
          (p: ProductoEnPedido) =>
            p.id_detalle === producto.id_detalle
              ? { ...p, cantidad: producto.cantidad }
              : p
        );

        this.recalcularPedido(pedido);
        this.toast.error('No se pudo disminuir la cantidad.');
      }
    });
  }

  setCantidadManual(pedido: PedidoDelUsuario, payload: any) {
    const nuevaCantidad = Number(payload.nuevaCantidad);

    if (!Number.isInteger(nuevaCantidad) || nuevaCantidad < 1) {
      this.toast.error('La cantidad debe ser un número entero mayor a 0.');
      return;
    }

    const productoOriginal = pedido.productosSeleccionados.find(p => p.id_detalle === payload.id_detalle);
    if (!productoOriginal) return;

    const cantidadAnterior = productoOriginal.cantidad;

    pedido.productosSeleccionados = pedido.productosSeleccionados.map(
      (p: ProductoEnPedido) =>
        p.id_detalle === payload.id_detalle
          ? { ...p, cantidad: nuevaCantidad }
          : p
    );

    this.recalcularPedido(pedido);

    this.pedidoService.actualizarCantidad(
      pedido.id_pedido!,
      payload.id_detalle,
      { cantidad: nuevaCantidad }
    ).subscribe({
      error: () => {
        // revertir
        pedido.productosSeleccionados = pedido.productosSeleccionados.map(
          (p: ProductoEnPedido) =>
            p.id_detalle === payload.id_detalle
              ? { ...p, cantidad: cantidadAnterior }
              : p
        );
        this.recalcularPedido(pedido);
        this.toast.error('No se pudo actualizar la cantidad.');
      }
    });
  }

  eliminarProducto(pedido: PedidoDelUsuario, producto: ProductoEnPedido) {

    const esUltimoProducto = pedido.productosSeleccionados.length === 1;

    if (esUltimoProducto) {
      Swal.fire({
        title: '¿Eliminar pedido completo?',
        html: `
        <p class="mb-2">
          <strong>${producto.nombre}</strong> es el único producto del pedido.
        </p>
        <p>
          Si continuás, se eliminará el pedido completo
          y saldrás del paquete.
        </p>
      `,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Sí, eliminar pedido',
        cancelButtonText: 'Cancelar',
        confirmButtonColor: 'var(--error)'
      }).then(result => {
        if (!result.isConfirmed) return;

        const paqueteId = pedido.paquetePublicado?.id_paquete_publicado;

        if (!paqueteId) {
          this.toast.error('No se pudo identificar el paquete.');
          return;
        }

        this.pedidoService
          .salirDelPaquete(paqueteId)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.pedidos.set(
                this.pedidos().filter(p => p.id_pedido !== pedido.id_pedido)
              );
              this.ajustarPaginaActual();
              this.toast.success('Pedido eliminado y salida del paquete confirmada.');
            },
            error: (err) => {
              this.toast.error(this.extractErrorMsg(err, 'No se pudo eliminar el pedido.'));
            }
          });
      });

      return;
    }

    // 📦 CASO A: hay más productos → eliminar solo el producto
    Swal.fire({
      title: '¿Eliminar producto?',
      text: producto.nombre,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Eliminar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: 'var(--error)',
      cancelButtonColor: 'var(--text-muted)'
    }).then(result => {
      if (!result.isConfirmed) return;

      this.pedidoService
        .eliminarProductoDelPedido(pedido.id_pedido!, producto.id_detalle)
        .subscribe({
          next: () => {
            pedido.productosSeleccionados =
              pedido.productosSeleccionados.filter(
                p => p.id_detalle !== producto.id_detalle
              );

            this.recalcularPedido(pedido);
            this.toast.success('Producto eliminado.');
          },
          error: () => {
            this.toast.error('No se pudo eliminar el producto.');
          }
        });
    });
  }


  // ------------------------------
  // NEGOCIO
  // ------------------------------
  salirDelPaquete(pedido: PedidoDelUsuario): void {

    const paqueteId = pedido.paquetePublicado?.id_paquete_publicado;

    if (!paqueteId) {
      this.toast.error('No se pudo identificar el paquete.');
      return;
    }

    Swal.fire({
      title: '¿Salir del paquete?',
      text: 'Perderás los productos reservados',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, salir',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: 'var(--error)',
      cancelButtonColor: 'var(--text-muted)'
    }).then(result => {
      if (!result.isConfirmed) return;

      this.pedidoService
        .salirDelPaquete(paqueteId)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => {
            this.pedidos.set(
              this.pedidos().filter(p => p.id_pedido !== pedido.id_pedido)
            );
            this.ajustarPaginaActual();
            this.toast.success('Saliste del paquete.');
          },
          error: (err) => {
            this.toast.error(this.extractErrorMsg(err, 'No se pudo salir del paquete. Intentá nuevamente.'));
          }
        });
    });
  }

  private ajustarPaginaActual(): void {
    const maxPage = Math.max(
      1,
      Math.ceil(this.pedidosFiltrados().length / this.itemsPorPagina())
    );
    if (this.paginaActual() > maxPage) {
      this.paginaActual.set(maxPage);
    }
  }

  private esEnergico(pedido: Pedido): boolean {
    return pedido.paquetePublicado?.tipo === TipoPaquete.ENERGICO;
  }

  finalizarCompra(pedido: PedidoDelUsuario) {
    const pedidoId = pedido.id_pedido;

    if (!pedidoId) {
      this.toast.error('Error: ID de pedido no válido');
      return;
    }

    const estadoActual = pedido.estado?.nombre?.toLowerCase();
    if (estadoActual !== 'pendiente') {
      this.toast.error('Este pedido ya fue procesado y no puede volver a pagarse.');
      return;
    }

    if (this.usuarioService.perfilUsuario() && !this.usuarioService.perfilCompleto()) {
      mostrarAvisoPerfilIncompleto(this.router, this.usuarioService.camposFaltantesPerfil());
      return;
    }

    if (this.esEnergico(pedido)) {
      this.pedidoService.confirmarReserva(pedidoId)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => {
            this.toast.success('¡Reserva confirmada! Tus productos están asegurados. Pagás al recibir la entrega.', '¡Listo!');
            this.cargarPedidos();
          },
          error: (err) => {
            if (esErrorPerfilIncompleto(err)) {
              this.usuarioService.getPerfil().subscribe({ error: () => {} });
              mostrarAvisoPerfilIncompleto(this.router);
              return;
            }
            this.toast.error(this.extractErrorMsg(err, 'No se pudo confirmar la reserva. Intentá nuevamente.'));
          }
        });
      return;
    }

    sessionStorage.setItem('pedido_en_pago', pedidoId.toString());

    this.pedidoService.iniciarCheckout(pedidoId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          const url = response?.checkoutUrl?.checkoutUrl;
          const esSeguro = this.isAllowedCheckoutUrl(url);
          if (!esSeguro) {
            sessionStorage.removeItem('pedido_en_pago');
            this.toast.error('URL de pago inválida. Contactá soporte.');
            return;
          }
          window.location.href = url;
        },
        error: (err) => {
          sessionStorage.removeItem('pedido_en_pago');
          if (esErrorPerfilIncompleto(err)) {
            this.usuarioService.getPerfil().subscribe({ error: () => {} });
            mostrarAvisoPerfilIncompleto(this.router);
            return;
          }
          this.toast.error(this.extractErrorMsg(err, 'No se pudo iniciar el pago. Intentá nuevamente.'));
          console.error('Error al crear preferencia:', err);
        }
      });
  }

  solicitarReembolso(pedido: PedidoDelUsuario): void {
    const pedidoId = pedido.id_pedido;
    if (!pedidoId) return;

    const esEnergico = this.esEnergico(pedido);

    const titulo = esEnergico ? '¿Cancelar reserva?' : '¿Solicitar reembolso?';
    const htmlMensaje = esEnergico
      ? `<p>¿Seguro que querés cancelar tu reserva en <strong>${pedido.paquetePublicado?.paqueteBase?.nombre ?? 'este paquete'}</strong>?</p>
         <p class="text-sm text-gray-500 mt-2">Los productos reservados serán liberados para otros compradores. No se te cobrará ningún cargo.</p>`
      : `<p>¿Seguro que querés pedir el reembolso de tu pedido en <strong>${pedido.paquetePublicado?.paqueteBase?.nombre ?? 'este paquete'}</strong>?</p>
         <p class="text-sm text-gray-500 mt-2">Si se aprueba, se devolverá el dinero a tu cuenta de Mercado Pago.</p>`;
    const btnTexto = esEnergico ? 'Sí, cancelar reserva' : 'Sí, pedir reembolso';
    const toastSuccessMsg = esEnergico
      ? 'Reserva cancelada correctamente.'
      : 'Reembolso solicitado correctamente. Recibirás un email de confirmación.';

    Swal.fire({
      title: titulo,
      html: htmlMensaje,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: btnTexto,
      confirmButtonColor: 'var(--error)',
      cancelButtonText: 'Cancelar'
    }).then(result => {
      if (!result.isConfirmed) return;

      this.pedidoService.solicitarReembolso(pedidoId)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => {
            this.toast.success(toastSuccessMsg, '¡Listo!');
            this.cargarPedidos();
          },
          error: (err) => {
            const defaultErr = esEnergico
              ? 'No se pudo cancelar la reserva. Intentá más tarde.'
              : 'No se pudo procesar el reembolso. Intentá más tarde.';
            this.toast.error(this.extractErrorMsg(err, defaultErr));
          }
        });
    });
  }
  // ------------------------------
  // HELPERS
  // ------------------------------
  private isAllowedCheckoutUrl(url: unknown): url is string {
    if (typeof url !== 'string') return false;

    const dominiosPermitidos = ['mercadopago.com', 'mercadopago.com.ar', 'mercadolibre.com'];

    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:') return false;

      const hostname = parsed.hostname.toLowerCase();
      return dominiosPermitidos.some(
        (dominio) => hostname === dominio || hostname.endsWith(`.${dominio}`)
      );
    } catch {
      return false;
    }
  }

  private extractErrorMsg(err: any, fallback: string): string {
    const body = err?.error;

    const normalize = (value: any): string | null => {
      if (!value) return null;

      if (typeof value === 'string') {
        return value.includes('[object') ? null : value;
      }

      if (Array.isArray(value)) {
        const joined = value
          .map((item) => normalize(item))
          .filter((item): item is string => Boolean(item))
          .join('. ');
        return joined || null;
      }

      if (typeof value === 'object') {
        if (value.constraints && typeof value.constraints === 'object') {
          return normalize(Object.values(value.constraints));
        }

        const keys = ['message', 'mensaje', 'error', 'errors'];
        for (const key of keys) {
          const norm = normalize(value[key]);
          if (norm) return norm;
        }
      }

      return null;
    };

    const bodyMsg = normalize(body);
    if (bodyMsg) return bodyMsg;

    const topMsg = normalize(err?.message);
    if (topMsg) return topMsg;

    return fallback;
  }

  onImageError(ev: Event): void {
    (ev.target as HTMLImageElement).src = '/assets/images/placeholder-product.png';
  }

  formatPrice(n: number): string {
    return n.toLocaleString('es-AR');
  }
}
