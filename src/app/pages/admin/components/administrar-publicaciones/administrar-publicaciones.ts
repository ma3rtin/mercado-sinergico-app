import { Component, computed, effect, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { PaquetePublicado } from '@app/models/PaquetesInterfaces/PaquetePublicado';
import { PaquetePublicadoService } from '@app/services/paquete/paquete-publicado.service';
import { EstadoPaquetePublicado } from '@app/models/PaquetesInterfaces/EstadoPaquetePublicado';
import { ButtonComponent } from '@app/shared/botones/buttonComponent';
import { IconComponent } from '@app/shared/icono/icono';
import { ToastService } from '@app/services/toast/toast.service';
import { AdminPaqueteCard } from '@app/shared/admin-paquete-card/admin-paquete-card';
import { BackButtonComponent } from '@app/shared/back-button/back-button';
import { PaginationComponent } from '@app/shared/paginacion/paginacion';
import { LoaderComponent } from '@app/shared/loader/loader';
import { LoadingOverlay } from '@app/shared/loading-overlay/loading-overlay';
import { escapeHtml } from '@app/shared/utils/html';

@Component({
  selector: 'app-administrar-publicaciones',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ButtonComponent,
    IconComponent,
    AdminPaqueteCard,
    BackButtonComponent,
    PaginationComponent,
    LoaderComponent,
    LoadingOverlay,
  ],
  templateUrl: './administrar-publicaciones.html',
})
export class AdministrarPublicacionesComponent implements OnInit {
  private paqueteService = inject(PaquetePublicadoService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);

  paquetes = signal<PaquetePublicado[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);
  searchTerm = signal('');
  estadoFiltro = signal<string>('todos');
  highlightedId = signal<number | null>(null);
  currentPage = signal(1);
  itemsPerPage = signal(10);
  mostrarArchivadas = signal(false);

  // ── Procesamiento de acciones (overlay bloqueante) ────────────
  isProcesando = signal<boolean>(false);
  overlayTitulo = signal<string>('Procesando...');
  overlayMensajes = signal<string[]>([]);

  readonly estadosFiltro = ['todos', 'activo', 'completo', 'confirmado', 'entregado', 'cancelado'];

  filteredPaquetes = computed(() => {
    const term = this.searchTerm().toLowerCase().trim();
    const estado = this.estadoFiltro().toLowerCase();
    return this.paquetes().filter(p => {
      const matchTerm = !term ||
        p.nombre?.toLowerCase().includes(term) ||
        p.paqueteBase?.nombre?.toLowerCase().includes(term) ||
        p.zona?.nombre?.toLowerCase().includes(term);
      const matchEstado = estado === 'todos' ||
        p.estado?.nombre?.toLowerCase().trim() === estado;
      return matchTerm && matchEstado;
    });
  });

  paginatedPaquetes = computed(() => {
    const all = this.filteredPaquetes();
    const page = this.currentPage();
    const limit = this.itemsPerPage();
    const start = (page - 1) * limit;
    return all.slice(start, start + limit);
  });

  constructor() {
    effect(() => {
      this.searchTerm();
      this.estadoFiltro();
      this.currentPage.set(1);
    }, { allowSignalWrites: true });

    effect(() => {
      this.mostrarArchivadas();
      this.loadPaquetes();
    }, { allowSignalWrites: true });
  }

  onPageChange(page: number): void {
    this.currentPage.set(page);
  }


  ngOnInit() {
    // queryParamMap emite sincrónicamente al suscribirse (BehaviorSubject)
    // → siempre se ejecuta en ngOnInit antes de la siguiente línea
    this.route.queryParamMap.subscribe(params => {
      const id = params.get('highlight');
      this.highlightedId.set(id ? Number(id) : null);
    });
  }


  loadPaquetes() {
    this.loading.set(true);
    this.error.set(null);
    this.paqueteService.getAllPaquetes(this.mostrarArchivadas()).subscribe({
      next: (data) => {
        this.paquetes.set(data);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('No se pudieron cargar los paquetes publicados.');
        this.loading.set(false);
      }
    });
  }

  // ── Acciones de la card ────────────────────────────────────────

  cerrarPaquete(paquete: PaquetePublicado) {
    const faltan = (paquete.cant_productos || 0) - (paquete.cant_usuarios_registrados || 0);
    faltan > 0
      ? `<p class="text-error font-bold mt-2">⚠️ Atención: Faltan ${faltan} cupos para llenarlo.</p>`
      : '<p class="text-success font-bold mt-2">¡El paquete está lleno!</p>';

    import('sweetalert2').then(({ default: Swal }) => {
      Swal.fire({
        title: '¿Confirmar compra con fabricante?',
        html: `<p>Confirmás la compra de <strong>${escapeHtml(paquete.paqueteBase?.nombre ?? 'este paquete')}</strong> con el proveedor.</p>
               <div class="mt-4 p-3 bg-blue-50 border border-blue-200 rounded text-sm text-blue-800 text-left">
                 <p class="mt-1">Todos los pedidos <strong>Pagados</strong> o <strong>Reservados</strong> pasarán a <strong>En preparación</strong> y los compradores recibirán un email de confirmación.</p>
               </div>`,
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: 'Sí, confirmar compra',
        confirmButtonColor: 'var(--brand-secondary)',
        cancelButtonText: 'Cancelar'
      }).then(result => {
        if (!result.isConfirmed) return;
        this.isProcesando.set(true);
        this.overlayTitulo.set('Confirmando compra...');
        this.overlayMensajes.set(['Confirmando compra con fabricante...', 'Notificando compradores...']);
        this.paqueteService.confirmarCompra(paquete.id_paquete_publicado!).pipe(
          finalize(() => this.isProcesando.set(false))
        ).subscribe({
          next: () => {
            this.toast.success(`"${paquete.paqueteBase?.nombre}" confirmado con el fabricante`, 'Compra confirmada');
            this.loadPaquetes();
          },
          error: () => {
            this.toast.error('Error al confirmar la compra.', 'Error');
          }
        });
      });
    });
  }

  /** Activo → Cancelado */
  cancelarPaquete(paquete: PaquetePublicado) {
    const esEnergico = paquete.tipo === 'ENERGICO' || paquete.paqueteBase?.tipo === 'ENERGICO';

    const titulo = esEnergico ? '¿Cancelar paquete?' : '¿Cancelar y reembolsar?';
    const html = esEnergico
      ? '<p><strong>Se cancelarán todas las reservas activas y se restituirá el stock físico.</strong></p><p class="text-sm text-gray-500 mt-2">Acción irreversible. Al ser pago contra entrega, no se realiza ningún cobro ni devolución de dinero.</p>'
      : '<p><strong>ESTO devolverá el dinero a todos los compradores.</strong></p><p class="text-sm text-gray-500 mt-2">Acción irreversible. Los compradores recibirán el mail de reembolso.</p>';
    const confirmBtn = esEnergico ? 'SÍ, CANCELAR PAQUETE' : 'SÍ, CANCELAR';
    const overlayMsg = esEnergico
      ? ['Cancelando reservas...', 'Restituyendo stock...', 'Notificando compradores...']
      : ['Procesando reembolsos...', 'Enviando mails de reembolso...'];
    const toastSubtitle = esEnergico ? 'Reservas canceladas y stock restituido' : 'Reembolso procesado';

    import('sweetalert2').then(({ default: Swal }) => {
      Swal.fire({
        title: titulo,
        html,
        icon: 'error',
        showCancelButton: true,
        confirmButtonColor: 'var(--error)',
        confirmButtonText: confirmBtn,
        cancelButtonText: 'No, volver'
      }).then(result => {
        if (!result.isConfirmed) return;
        this.isProcesando.set(true);
        this.overlayTitulo.set('Cancelando paquete...');
        this.overlayMensajes.set(overlayMsg);
        this.paqueteService.cancelarPaquete(paquete.id_paquete_publicado!).pipe(
          finalize(() => this.isProcesando.set(false))
        ).subscribe({
          next: (updated: PaquetePublicado) => {
            this.toast.success(`"${paquete.paqueteBase?.nombre}" cancelado`, toastSubtitle);
            this._actualizarPaqueteEnLista(updated);
          },
          error: () => {
            this.toast.error('Error al intentar cancelar el paquete.', 'Error');
          }
        });
      });
    });
  }

  /** Duplicar publicación */
  duplicarPaquete(paquete: PaquetePublicado) {
    this.isProcesando.set(true);
    this.overlayTitulo.set('Duplicando paquete...');
    this.overlayMensajes.set(['Copiando datos del paquete...', 'Replicando productos...']);
    this.paqueteService.duplicarPaquete(paquete.id_paquete_publicado!).pipe(
      finalize(() => this.isProcesando.set(false))
    ).subscribe({
      next: (nuevoPaquete) => {
        this.toast.info('Duplicación creada. Revisá y completá los datos antes de guardar.', '¡Revisión requerida!');
        this.router.navigate(['/admin/publicar-paquete'], { queryParams: { duplicadoId: nuevoPaquete.id_paquete_publicado } });
      },
      error: () => this.toast.error('Error al duplicar la publicación')
    });
  }

  /** Notificar Compradores (Acción manual) */
  notificarCompradores(paquete: PaquetePublicado) {
    import('sweetalert2').then(({ default: Swal }) => {
      const nombrePaquete = paquete.paqueteBase?.nombre ?? 'este paquete';
      const ultimaNotificacion = paquete.ultimaNotificacion ? new Date(paquete.ultimaNotificacion) : null;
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
          <strong style="color:#2E608C;">${escapeHtml(nombrePaquete)}</strong>.
        </p>${avisoReenvio}
      `;
      Swal.fire({
        title: '¿Enviar notificación a compradores?',
        html,
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: 'var(--brand-secondary)',
        cancelButtonColor: 'var(--text-muted)',
        confirmButtonText: 'Sí, enviar',
        cancelButtonText: 'Cancelar'
      }).then(result => {
        if (!result.isConfirmed) return;
        this.isProcesando.set(true);
        this.overlayTitulo.set('Notificando compradores...');
        this.overlayMensajes.set(['Preparando notificaciones...', 'Enviando emails...']);
        this.paqueteService.notificarCompradores(paquete.id_paquete_publicado!).pipe(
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
            this._actualizarPaqueteEnLista({ ...paquete, ultimaNotificacion: new Date() });
            this.toast.success(
              `Notificación enviada a ${res.notificados} comprador/es.`,
              '¡Aviso enviado!'
            );
          },
          error: (err) => this.toast.error(err?.error?.message ?? 'Error al enviar la notificación.', 'Error')
        });
      });
    });
  }
  verDetalle(paquete: PaquetePublicado) {
    this.router.navigate(['/admin/administrar-publicacion', paquete.id_paquete_publicado]);
  }

  archivarPaquete(paquete: PaquetePublicado) {
    const nuevoEstado = !paquete.archivado;
    const accion = nuevoEstado ? 'archivar' : 'desarchivar';
    import('sweetalert2').then(({ default: Swal }) => {
      Swal.fire({
        title: `¿${nuevoEstado ? 'Archivar' : 'Desarchivar'} publicación?`,
        text: `El paquete "${paquete.paqueteBase?.nombre || paquete.nombre}" se cambiará de estado.`,
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: nuevoEstado ? 'Archivar' : 'Desarchivar',
        cancelButtonText: 'Cancelar',
        confirmButtonColor: 'var(--brand-secondary)',
      }).then(result => {
        if (!result.isConfirmed) return;
        this.isProcesando.set(true);
        this.overlayTitulo.set(`${nuevoEstado ? 'Archivando' : 'Desarchivando'} publicación...`);
        this.overlayMensajes.set(['Actualizando estado...']);
        this.paqueteService.archivarPaquete(paquete.id_paquete_publicado!, nuevoEstado).pipe(
          finalize(() => this.isProcesando.set(false))
        ).subscribe({
          next: () => {
            this.toast.success(`"${paquete.paqueteBase?.nombre || paquete.nombre}" ${nuevoEstado ? 'archivado' : 'desarchivado'} con éxito`);
            this.loadPaquetes();
          },
          error: () => {
            this.toast.error(`Error al intentar ${accion} el paquete.`, 'Error');
          }
        });
      });
    });
  }

  // ── Helpers de estilo ──────────────────────────────────────────

  getEstadoClasses(estado?: EstadoPaquetePublicado): string {
    if (!estado) return 'bg-status-neutral-bg text-status-neutral-text border-transparent';
    switch (estado.nombre?.toLowerCase().trim()) {
      case 'activo': return 'bg-status-active-bg text-status-active-text border-status-active-text/20';
      case 'pendiente': return 'bg-status-pending-bg text-status-pending-text border-status-pending-text/20';
      case 'en preparación': return 'bg-brand-primary-light text-brand-secondary border-focus';
      case 'finalizado': return 'bg-status-active-bg text-secondary border-secondary/20';
      case 'cancelado': return 'bg-error-light text-error border-error-light';
      case 'eliminado': return 'bg-status-closed-bg text-status-closed-text border-transparent';
      default: return 'bg-status-neutral-bg text-status-neutral-text border-transparent';
    }
  }

  isHighlighted(paquete: PaquetePublicado): boolean {
    return this.highlightedId() !== null && paquete.id_paquete_publicado === this.highlightedId();
  }

  getStockPct(p: PaquetePublicado): number {
    if (!p.cant_productos) return 0;
    return Math.min(100, Math.round(((p.cant_productos_reservados ?? 0) / p.cant_productos) * 100));
  }

  getStockBarColor(pct: number): string {
    if (pct >= 100) return 'bg-success';
    if (pct >= 75) return 'bg-brand-primary';
    if (pct >= 50) return 'bg-brand-cta';
    return 'bg-border-default';
  }

  getDiasRestantes(fechaFin?: Date): number {
    if (!fechaFin) return 0;
    return Math.ceil((new Date(fechaFin).getTime() - Date.now()) / 86400000);
  }

  formatFecha(fecha?: Date): string {
    if (!fecha) return 'N/A';
    return new Date(fecha).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  onSearch(event: Event) {
    this.searchTerm.set((event.target as HTMLInputElement).value);
  }

  setEstadoFiltro(estado: string) {
    this.estadoFiltro.set(estado);
  }

  volver() {
    this.router.navigate(['/admin/perfil']);
  }

  // ── Helpers internos ──────────────────────────────────────────

  private _actualizarPaqueteEnLista(updated: PaquetePublicado) {
    this.paquetes.update(lista =>
      lista.map(p => p.id_paquete_publicado === updated.id_paquete_publicado ? updated : p)
    );
  }

  private _mockearEstado(paquete: PaquetePublicado, nuevoEstado: string) {
    this.paquetes.update(lista =>
      lista.map(p => p.id_paquete_publicado === paquete.id_paquete_publicado
        ? { ...p, estado: { ...p.estado, nombre: nuevoEstado, id_estado: p.estado?.id_estado ?? 0 } }
        : p
      )
    );
  }
}
