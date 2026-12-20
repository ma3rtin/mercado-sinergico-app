import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { PaquetePublicado } from '@app/models/PaquetesInterfaces/PaquetePublicado';
import { Pedido } from '@app/models/PedidosInterfaces/Pedido';
import { PaquetePublicadoService } from '@app/services/paquete/paquete-publicado.service';
import { EstadoPaquetePublicado } from '@app/models/PaquetesInterfaces/EstadoPaquetePublicado';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ButtonComponent } from '@app/shared/botones/buttonComponent';
import { IconComponent } from '@app/shared/icono/icono';
import { BackButtonComponent } from '@app/shared/back-button/back-button';
import { ToastService } from '@app/services/toast/toast.service';
import { LoaderComponent } from '@app/shared/loader/loader';
import { LoadingOverlay } from '@app/shared/loading-overlay/loading-overlay';
import { InfoTooltipComponent } from '@app/shared/info-tooltip/info-tooltip';
import { PaginationComponent } from '@app/shared/paginacion/paginacion';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-administrar-publicacion-detalle',
  standalone: true,
  imports: [CommonModule, ButtonComponent, IconComponent, FormsModule, BackButtonComponent, LoaderComponent, LoadingOverlay, InfoTooltipComponent, PaginationComponent],
  templateUrl: './administrar-publicacion-detalle.html',
})
export class AdministrarPublicacionDetalleComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private paqueteService = inject(PaquetePublicadoService);
  private toast = inject(ToastService);

  paquete = signal<PaquetePublicado | null>(null);
  loading = signal(true);
  error = signal<string | null>(null);
  enviandoMail = signal(false);

  isProcesando = signal<boolean>(false);
  overlayTitulo = signal<string>('Procesando...');
  overlayMensajes = signal<string[]>([]);

  // ── Búsqueda y filtros de pedidos ───────────────────────────
  busquedaPedido = signal('');
  filtrEstadoPedido = signal<number | null>(null);
  pedidoSeleccionado = signal<Pedido | null>(null);
  paginaActualPedidos = signal(1);
  itemsPorPaginaPedidos = signal(10);

  // ── Señas Computadas ──────────────────────────────────────────

  stockPct = computed(() => {
    const p = this.paquete();
    if (!p?.cant_productos) return 0;
    return Math.min(100, Math.round(((p.cant_productos_reservados ?? 0) / p.cant_productos) * 100));
  });

  diasRestantes = computed(() => {
    const fechaFin = this.paquete()?.fecha_fin;
    if (!fechaFin) return 0;
    return Math.ceil((new Date(fechaFin).getTime() - Date.now()) / 86400000);
  });

  // ── Estado del paquete ───────────────────────────────────────
  esActivo = computed(() => this.paquete()?.estado?.nombre?.toLowerCase().trim() === 'activo');
  esCompleto = computed(() => this.paquete()?.estado?.nombre?.toLowerCase().trim() === 'completo');
  esConfirmado = computed(() => this.paquete()?.estado?.nombre?.toLowerCase().trim() === 'confirmado');
  esEntregado = computed(() => this.paquete()?.estado?.nombre?.toLowerCase().trim() === 'entregado');
  esCancelado = computed(() => this.paquete()?.estado?.nombre?.toLowerCase().trim() === 'cancelado');

  // ── Permisos de acción ───────────────────────────────────────

  puedeNotificar = computed(() => this.esActivo());
  puedeConfirmar = computed(() => this.esCompleto() || this.esActivo());
  puedeEntregar = computed(() => this.esConfirmado());
  puedeMarcarEnCamino = computed(() => this.esConfirmado());
  puedeCancelar = computed(() => !this.esCancelado() && !this.esEntregado());
  puedeDescargar = computed(() => this.esConfirmado() || this.esEntregado());

  montoTotal = computed(() => {
    const p = this.paquete();
    if (!p?.monto_total) return 0;
    return p.monto_total;
  });

  urgenciaColor = computed(() => {
    const dias = this.diasRestantes();
    if (dias <= 0) return 'text-error';
    if (dias <= 3) return 'text-warning';
    if (dias <= 7) return 'text-brand-cta-hover';
    return 'text-text-secondary';
  });

  urgenciaBg = computed(() => {
    const dias = this.diasRestantes();
    if (dias <= 0) return 'bg-error';
    if (dias <= 3) return 'bg-warning';
    if (dias <= 7) return 'bg-brand-cta';
    return 'bg-brand-secondary';
  });

  pedidosFiltrados = computed(() => {
    const pedidos = this.paquete()?.pedidos ?? [];
    const busqueda = this.busquedaPedido().toLowerCase().trim();
    const estadoFiltro = this.filtrEstadoPedido();
    return pedidos.filter(p => {
      const matchBusqueda = !busqueda ||
        (p.usuario?.nombre ?? '').toLowerCase().includes(busqueda) ||
        (p.usuario?.email ?? '').toLowerCase().includes(busqueda) ||
        String(p.id_pedido ?? '').includes(busqueda);
      const matchEstado = estadoFiltro === null || p.estadoId === estadoFiltro;
      return matchBusqueda && matchEstado;
    });
  });

  pedidosPaginados = computed(() => {
    const all = this.pedidosFiltrados();
    const page = this.paginaActualPedidos();
    const limit = this.itemsPorPaginaPedidos();
    const start = (page - 1) * limit;
    return all.slice(start, start + limit);
  });

  onBusquedaPedidoChange(valor: string): void {
    this.busquedaPedido.set(valor);
    this.paginaActualPedidos.set(1);
  }

  setEstadoPedidoFiltro(estadoId: number | null): void {
    this.filtrEstadoPedido.set(estadoId);
    this.paginaActualPedidos.set(1);
  }

  limpiarFiltrosPedidos(): void {
    this.busquedaPedido.set('');
    this.filtrEstadoPedido.set(null);
    this.paginaActualPedidos.set(1);
  }

  onPaginaPedidosChange(page: number): void {
    this.paginaActualPedidos.set(page);
  }

  onItemsPorPaginaPedidosChange(limit: number): void {
    this.itemsPorPaginaPedidos.set(limit);
  }

  /** Pedidos En preparación disponibles para marcar en camino */
  pedidosEnPreparacion = computed(() =>
    (this.paquete()?.pedidos ?? []).filter(p => p.estadoId === 4)
  );

  isEnergico = computed(() => {
    const p = this.paquete();
    return p?.tipo === 'ENERGICO' || p?.paqueteBase?.tipo === 'ENERGICO';
  });

  ngOnInit() {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!id) {
      this.error.set('ID de paquete inválido.');
      this.loading.set(false);
      return;
    }
    this.loadPaquete(id);
  }

  loadPaquete(id: number) {
    this.loading.set(true);
    this.paqueteService.getPaqueteById(id).subscribe({
      next: (data) => {
        this.paquete.set(data);
        const maxPage = Math.max(
          1,
          Math.ceil(this.pedidosFiltrados().length / this.itemsPorPaginaPedidos())
        );
        if (this.paginaActualPedidos() > maxPage) {
          this.paginaActualPedidos.set(maxPage);
        }
        this.loading.set(false);
      },
      error: () => {
        this.error.set('No se pudo cargar la publicación.');
        this.loading.set(false);
      }
    });
  }

  // ── Modal detalle pedido ──────────────────────────────────────

  abrirDetallePedido(pedido: Pedido) {
    this.pedidoSeleccionado.set(pedido);
  }

  cerrarDetallePedido() {
    this.pedidoSeleccionado.set(null);
  }


  /** Completo (o Activo) → Confirmado */
  confirmarCompra() {
    const p = this.paquete();
    if (!p?.id_paquete_publicado) return;
    const faltan = (p.cant_productos || 0) - (p.cant_usuarios_registrados || 0);
    faltan > 0
      ? `<p class="text-error font-bold mt-2">⚠️ Atención: Faltan ${faltan} cupos para llenarlo.</p>`
      : '<p class="text-success font-bold mt-2">¡El paquete está lleno!</p>';

    Swal.fire({
      title: '¿Confirmar compra con fabricante?',
      html: `
        <p style="color:#374151; font-size:15px; line-height:1.6;">
          Se confirmará la compra del paquete
          <strong style="color:#2E608C;">${p.paqueteBase?.nombre ?? 'este paquete'}</strong>
          con el proveedor.
        </p>
        <p style="color:#6b7280; font-size:13px; margin-top:8px;">
          Todos los pedidos <strong>Pagados</strong> o <strong>Reservados</strong> pasarán a <strong>En preparación</strong>
          y los compradores recibirán un email de confirmación.
        </p>
      `,
      icon: 'question',
      iconColor: '#2E608C',
      showCancelButton: true,
      confirmButtonText: '📧 Confirmar y notificar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#2E608C',
      cancelButtonColor: '#9ca3af',
    }).then(result => {
      if (result.isConfirmed) {
        this.enviandoMail.set(true);
        this.isProcesando.set(true);
        this.overlayTitulo.set('Confirmando compra...');
        this.overlayMensajes.set(['Confirmando compra con fabricante...', 'Notificando compradores...']);
        this.paqueteService.confirmarCompra(p.id_paquete_publicado!).pipe(
          finalize(() => {
            this.enviandoMail.set(false);
            this.isProcesando.set(false);
          })
        ).subscribe({
          next: (res) => {
            this.toast.success(res.message ?? 'Compra confirmada correctamente');
            this.loadPaquete(p.id_paquete_publicado!);
          },
          error: () => {
            this.toast.error('Error al confirmar la compra. Intentá de nuevo.');
          }
        });
      }
    });
  }

  /** Confirmado → Entregado */
  marcarEntregado() {
    const p = this.paquete();
    if (!p?.id_paquete_publicado) return;

    Swal.fire({
      title: '¿Completar pedido?',
      html: `<p>Marcás <strong>${p.paqueteBase?.nombre}</strong> como <strong>Finalizado</strong>.</p>
             <div class="mt-4 p-3 bg-info-light border border-brand-primary-light rounded text-sm text-brand-secondary text-left">
               <p class="font-bold flex items-center gap-2"><span class="text-xl">✅</span> ¡Paquete lleno!</p>
               <p class="mt-1">Al completar podrás <strong>descargar los partes de logística y de proveedor</strong>.</p>
             </div>
             <p class="text-sm text-gray-500 mt-4">Los compradores y el admin recibirán un mail notificando que se completó.</p>`,
      icon: 'success',
      showCancelButton: true,
      confirmButtonColor: '#2E608C',
      cancelButtonColor: '#9ca3af',
      confirmButtonText: 'Sí, marcar como entregado',
      cancelButtonText: 'Cancelar'
    }).then(result => {
      if (!result.isConfirmed) return;
      this.isProcesando.set(true);
      this.overlayTitulo.set('Marcando como entregado...');
      this.overlayMensajes.set(['Actualizando estado...', 'Notificando compradores...']);
      this.paqueteService.marcarEntregado(p.id_paquete_publicado!).pipe(
        finalize(() => this.isProcesando.set(false))
      ).subscribe({
        next: () => {
          this.toast.success(`"${p.paqueteBase?.nombre}" marcado como entregado`, 'Paquete entregado');
          this.loadPaquete(p.id_paquete_publicado!);
        },
        error: () => this.toast.error('Error al marcar como entregado.', 'Error')
      });
    });
  }

  /** Ir a la vista de Gestión de Envíos */
  irAGestionEnvios() {
    const p = this.paquete();
    if (!p?.id_paquete_publicado) return;
    this.router.navigate(['/admin/administrar-publicacion', p.id_paquete_publicado, 'envios']);
  }

  cancelarPaquete() {
    const p = this.paquete();
    if (!p?.id_paquete_publicado) return;

    const esEnergico = this.isEnergico();
    const titulo = esEnergico ? '¿Cancelar paquete?' : '¿Cancelar y reembolsar?';
    const html = esEnergico
      ? '<p><strong>Se cancelarán todas las reservas activas y se restituirá el stock físico.</strong></p><p class="text-sm text-gray-500 mt-2">Acción irreversible. Al ser pago contra entrega, no se realiza ningún cobro ni devolución de dinero.</p>'
      : '<p><strong>ESTO devolverá el dinero a todos los compradores.</strong></p><p class="text-sm text-gray-500 mt-2">Acción irreversible. Los compradores recibirán el mail de reembolso.</p>';
    const confirmBtn = esEnergico ? 'SÍ, CANCELAR PAQUETE' : 'SÍ, CANCELAR';
    const overlayMsg = esEnergico
      ? ['Cancelando reservas...', 'Restituyendo stock físico...', 'Notificando compradores...']
      : ['Procesando reembolsos...', 'Enviando mails de reembolso...'];
    const toastSubtitle = esEnergico ? 'Reservas canceladas y stock restituido' : 'Reembolso procesado';

    Swal.fire({
      title: titulo,
      html,
      icon: 'error',
      showCancelButton: true,
      confirmButtonColor: '#B92905',
      confirmButtonText: confirmBtn,
      cancelButtonText: 'No, volver'
    }).then(result => {
      if (!result.isConfirmed) return;
      this.isProcesando.set(true);
      this.overlayTitulo.set('Cancelando paquete...');
      this.overlayMensajes.set(overlayMsg);
      this.paqueteService.cancelarPaquete(p.id_paquete_publicado!).pipe(
        finalize(() => this.isProcesando.set(false))
      ).subscribe({
        next: () => {
          this.toast.success(`"${p.paqueteBase?.nombre}" cancelado`, toastSubtitle);
          this.loadPaquete(p.id_paquete_publicado!);
        },
        error: () => this.toast.error('Error al intentar cancelar el paquete.', 'Error')
      });
    });
  }

  duplicarPaquete() {
    const p = this.paquete();
    if (!p?.id_paquete_publicado) return;
    this.isProcesando.set(true);
    this.overlayTitulo.set('Duplicando paquete...');
    this.overlayMensajes.set(['Copiando datos del paquete...', 'Replicando productos...']);
    this.paqueteService.duplicarPaquete(p.id_paquete_publicado).pipe(
      finalize(() => this.isProcesando.set(false))
    ).subscribe({
      next: (nuevoPaquete) => {
        this.toast.info('Duplicación creada. Revisá y completá los datos antes de guardar.', '¡Revisión requerida!');
        this.router.navigate(['/admin/publicar-paquete'], { queryParams: { duplicadoId: nuevoPaquete.id_paquete_publicado } });
      },
      error: () => this.toast.error('Error al duplicar la publicación')
    });
  }

  notificarCompradores() {
    const p = this.paquete();
    if (!p?.id_paquete_publicado) return;
    const nombrePaquete = p.paqueteBase?.nombre ?? 'este paquete';
    const ultimaNotificacion = p.ultimaNotificacion ? new Date(p.ultimaNotificacion) : null;
    const avisoReenvio = ultimaNotificacion
      ? `
      <p style="color:#92400e; background:#fffbeb; border:1px solid #fde68a; border-radius:8px; padding:8px 12px; font-size:13px; margin-top:10px; text-align:left;">
        ⚠️ Este paquete ya fue notificado el ${ultimaNotificacion.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}.
        Esta acción <strong>reenvía</strong> el email a los compradores.
      </p>`
      : '';
    const html = `
      <p style="color:#374151; font-size:15px; line-height:1.6;">
        Se enviará un recordatorio de cierre a todos los compradores activos de
        <strong style="color:#2E608C;">${nombrePaquete}</strong>.
      </p>${avisoReenvio}
    `;
    Swal.fire({
      title: '¿Enviar notificación a compradores?',
      html,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#2E608C',
      cancelButtonColor: '#9ca3af',
      confirmButtonText: 'Sí, enviar',
      cancelButtonText: 'Cancelar'
    }).then(result => {
      if (!result.isConfirmed) return;
      this.isProcesando.set(true);
      this.overlayTitulo.set('Notificando compradores...');
      this.overlayMensajes.set(['Preparando notificaciones...', 'Enviando emails...']);
      this.paqueteService.notificarCompradores(p.id_paquete_publicado!).pipe(
        finalize(() => this.isProcesando.set(false))
      ).subscribe({
        next: (res) => {
          if (res.notificados === 0) {
            this.toast.info(
              res.mensaje || 'No hay compradores activos para notificar.',
              'Sin destinatarios'
            );
            return;
          }
          this.paquete.update(actual =>
            actual ? { ...actual, ultimaNotificacion: new Date() } : actual
          );
          this.toast.success(
            `Notificación enviada a ${res.notificados} comprador/es.`,
            '¡Aviso enviado!'
          );
        },
        error: (err) => this.toast.error(err?.error?.message ?? 'Error al enviar la notificación.', 'Error')
      });
    });
  }



  // ── Reportes CSV ──────────────────────────────────────────────

  descargarParteProveedor() {
    const p = this.paquete();
    if (!p) return;

    // Pedidos Pagados (2), En preparación (4), En camino (5), Recibido (6), Reservados (7)
    const pedidosActivos = (p.pedidos ?? []).filter(ped =>
      ped.estadoId !== null && [2, 4, 5, 6, 7].includes(ped.estadoId!)
    );

    const consolidado = new Map<string, { id: number; nombre: string; marca: string; precio: number; cantidad: number; variante: string }>();

    p.paqueteBase?.productos?.forEach(pp => {
      const prod = pp.producto;
      if (!prod) return;
      const key = `${prod.id_producto || prod.id}-`;
      consolidado.set(key, {
        id: (prod.id_producto || prod.id) as number,
        nombre: prod.nombre,
        marca: typeof prod.marca === 'string' ? prod.marca : (prod.marca?.nombre ?? 'N/A'),
        precio: prod.precio,
        cantidad: 0,
        variante: '-'
      });
    });

    pedidosActivos.forEach(pedido => {
      pedido.pedidoProductos?.forEach(pp => {
        const key = `${pp.productoId}-${pp.variante ?? ''}`;
        const current = consolidado.get(key) || {
          id: pp.productoId,
          nombre: pp.producto?.nombre ?? 'N/A',
          marca: typeof pp.producto?.marca === 'string' ? pp.producto.marca : (pp.producto?.marca?.nombre ?? 'N/A'),
          precio: pp.producto?.precio ?? 0,
          cantidad: 0,
          variante: pp.variante ?? '-'
        };
        current.cantidad += pp.cantidad;
        consolidado.set(key, current);
      });
    });

    let totalGral = 0;
    const itemRows = Array.from(consolidado.values()).map(info => {
      const subtotal = info.precio * info.cantidad;
      totalGral += subtotal;
      return `${info.id};"${this.scrubForCsv(info.nombre)}";"${this.scrubForCsv(info.variante)}";"${this.scrubForCsv(info.marca)}";${info.precio};${info.cantidad};${subtotal}`;
    });

    const now = new Date().toLocaleString('es-AR');
    const rows = [
      'sep=;',
      '# REPORTES MERCADO SINERGICO #',
      '"Tipo";"REPORTE PARA PROVEEDOR"',
      `"Paquete";"${this.scrubForCsv(p.paqueteBase?.nombre)} (ID: ${p.id_paquete_publicado})"`,
      `"Zona";"${this.scrubForCsv(p.zona?.nombre)}"`,
      `"Fecha Generacion";"${now}"`,
      `"Pedidos Involucrados";"${pedidosActivos.length}"`,
      '',
      '"SKU (ID)";"Producto";"Variante/Modelo";"Marca";"Precio Unit.";"Cant. Total";"Subtotal"',
      ...itemRows,
      '',
      `"";"";"";"";"";"TOTAL A FACTURAR";${totalGral}`
    ];

    this.downloadCsv(rows.join('\n'), `PROVEEDOR-${p.paqueteBase?.nombre?.replace(/\s+/g, '_')}.csv`);
    this.toast.success('Reporte de proveedor generado');
  }

  descargarParteLogistica() {
    const p = this.paquete();
    if (!p) return;

    const pedidosActivos = (p.pedidos ?? []).filter(ped =>
      ped.estadoId !== null && [2, 4, 5, 6, 7].includes(ped.estadoId!)
    );
    const now = new Date().toLocaleString('es-AR');
    let totalRecaudado = 0;

    const buyerRows = pedidosActivos.map(ped => {
      const id = ped.id_pedido ?? 'N/A';
      const nombre = this.scrubForCsv(ped.usuario?.nombre);
      const email = this.scrubForCsv(ped.usuario?.email);
      const total = ped.monto_total ?? 0;
      totalRecaudado += total;
      const estado = this.getEstadoPedidoLabel(ped.estadoId);

      const detalle = this.scrubForCsv((ped.pedidoProductos ?? [])
        .map(pp => `${pp.cantidad}x ${pp.producto?.nombre}${pp.variante ? ' (' + pp.variante + ')' : ''}`)
        .join(' | '));

      return `${id};"${nombre}";"${detalle}";"${email}";${total};"${estado}"`;
    });

    const rows: string[] = [
      'sep=;',
      '# REPORTES MERCADO SINERGICO #',
      '"Tipo";"HOJA DE RUTA / LOGISTICA"',
      `"Paquete";"${this.scrubForCsv(p.paqueteBase?.nombre)} (ID: ${p.id_paquete_publicado})"`,
      `"Zona";"${this.scrubForCsv(p.zona?.nombre)}"`,
      `"Fecha Generacion";"${now}"`,
      `"Pedidos Involucrados";"${pedidosActivos.length}"`,
      '',
      '"ID Pedido";"Comprador";"Detalle Productos";"Email";"Total Pedido";"Estado"',
      ...buyerRows,
      '',
      `"";"";"";"";"TOTAL PAGADO RECAUDADO";${totalRecaudado}`
    ];

    if (pedidosActivos.length === 0) {
      rows.push('', '"INFO";"No se registran pedidos involucrados para este paquete aun."');
    }

    this.downloadCsv(rows.join('\n'), `LOGISTICA-${p.paqueteBase?.nombre?.replace(/\s+/g, '_')}.csv`);
    this.toast.success('Reporte de logística generado');
  }

  private downloadCsv(content: string, filename: string) {
    const blob = new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  private scrubForCsv(v: any): string {
    if (v === null || v === undefined) return 'N/A';
    return v.toString()
      .replace(/"/g, '""')
      .replace(/[;\n\r]/g, ' ');
  }

  // ── Helpers ───────────────────────────────────────────────────

  getEstadoClasses(estado?: EstadoPaquetePublicado): string {
    if (!estado) return 'bg-status-neutral-bg text-status-neutral-text';
    switch (estado.nombre?.toLowerCase().trim()) {
      case 'activo': return 'bg-status-active-bg text-status-active-text';
      case 'completo': return 'bg-status-info-bg text-status-info-text';
      case 'confirmado': return 'bg-status-neutral-bg text-brand-secondary';
      case 'entregado': return 'bg-success-light text-success';
      case 'cancelado': return 'bg-error-light text-error';
      default: return 'bg-status-neutral-bg text-status-neutral-text';
    }
  }

  getEstadoPedidoClasses(estadoId?: number): string {
    switch (estadoId) {
      case 1: return 'bg-status-pending-bg text-status-pending-text';   // Pendiente
      case 2: return 'bg-status-active-bg text-status-active-text';     // Pagado
      case 3: return 'bg-status-neutral-bg text-text-secondary';        // Reembolsado
      case 4: return 'bg-brand-primary-light text-brand-secondary border border-brand-primary/30 whitespace-nowrap'; // En preparación
      case 5: return 'bg-brand-primary/20 text-brand-primary-hover border border-brand-primary/30 whitespace-nowrap'; // En camino
      case 6: return 'bg-success-light text-success border border-success/30 whitespace-nowrap'; // Recibido
      case 7: return 'bg-amber-100 text-amber-800 border border-amber-300 whitespace-nowrap'; // Reservado
      case 8: return 'bg-error-light text-error border border-error/30 whitespace-nowrap'; // Cancelado
      default: return 'bg-status-neutral-bg text-status-neutral-text';
    }
  }

  getEstadoPedidoLabel(estadoId?: number): string {
    switch (estadoId) {
      case 1: return 'Pendiente';
      case 2: return 'Pagado';
      case 3: return 'Reembolsado';
      case 4: return 'En preparación';
      case 5: return 'En camino';
      case 6: return 'Recibido';
      case 7: return 'Reservado';
      case 8: return 'Cancelado';
      default: return 'Desconocido';
    }
  }

  formatFecha(fecha?: Date): string {
    if (!fecha) return 'N/A';
    return new Date(fecha).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  formatMonto(monto?: number | null): string {
    if (monto === undefined || monto === null) return 'N/A';
    return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(monto);
  }

  getSubtotalProductos(): number {
    const productos = this.pedidoSeleccionado()?.pedidoProductos;
    if (!productos?.length) return 0;
    return productos.reduce((acc, pp) => acc + (pp.producto?.precio || 0) * pp.cantidad, 0);
  }

  volver() {
    this.router.navigate(['/admin/administrar-publicaciones']);
  }

  getEstadoClasesStr(estadoNombre?: string): string {
    switch (estadoNombre?.toLowerCase().trim()) {
      case 'activo': return 'bg-status-active-bg text-status-active-text border-status-active-text/20';
      case 'pendiente': return 'bg-status-pending-bg text-status-pending-text border-status-pending-text/20';
      case 'en preparación': return 'bg-brand-primary-light text-brand-secondary border-focus';
      case 'finalizado': return 'bg-status-active-bg text-secondary border-secondary/20';
      case 'cancelado': return 'bg-error-light text-error border-error-light';
      default: return 'bg-status-neutral-bg text-status-neutral-text border-transparent';
    }
  }
}
