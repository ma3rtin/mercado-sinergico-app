import { Component, computed, DestroyRef, ElementRef, inject, OnInit, signal, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { PaquetePublicado } from '@app/models/PaquetesInterfaces/PaquetePublicado';
import { PaquetePublicadoService } from '@app/services/paquete/paquete-publicado.service';
import { ButtonComponent } from '@app/shared/botones/buttonComponent';
import { IconComponent } from '@app/shared/icono/icono';
import { UsuarioService } from '@app/services/usuario/usuario.service';
import { Usuario } from '@app/models/UsuarioInterfaces/Usuario';
import { ToastService } from '@app/services/toast/toast.service';
import { AdminPaqueteCard } from '@app/shared/admin-paquete-card/admin-paquete-card';
import { LoaderComponent } from '@app/shared/loader/loader';
import { LoadingOverlay } from '@app/shared/loading-overlay/loading-overlay';
import { PaginationComponent } from '@app/shared/paginacion/paginacion';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

const ITEMS_POR_PAGINA = 5;

@Component({
  selector: 'app-perfil-admin',
  standalone: true,
  imports: [CommonModule, RouterModule, ButtonComponent, IconComponent, AdminPaqueteCard, LoaderComponent, LoadingOverlay, PaginationComponent],
  templateUrl: './perfil-admin.html',
  styleUrl: './perfil-admin.css',
})
export class PerfilAdmin implements OnInit {
  // Servicios
  private paquetePublicadoService = inject(PaquetePublicadoService);
  private usuarioService = inject(UsuarioService);
  private router = inject(Router);
  private toastService = inject(ToastService);
  private destroyRef = inject(DestroyRef);

  @ViewChild('seccionCompletos') seccionCompletos?: ElementRef<HTMLElement>;
  @ViewChild('seccionFinalizados') seccionFinalizados?: ElementRef<HTMLElement>;

  readonly itemsPorPagina = ITEMS_POR_PAGINA;

  usuario = signal<Usuario | null>(null);

  paquetesCompletos = signal<PaquetePublicado[]>([]);
  loadingCompletos = signal(true);
  errorCompletos = signal<string | null>(null);
  paginaActualCompletos = signal(1);

  paquetesFinalizados = signal<PaquetePublicado[]>([]);
  loadingFinalizados = signal(true);
  errorFinalizados = signal<string | null>(null);
  paginaActualFinalizados = signal(1);

  isProcesando = signal<boolean>(false);
  overlayTitulo = signal<string>('Procesando...');
  overlayMensajes = signal<string[]>([]);

  // 📐 Computed — Paginación de completos y finalizados
  readonly totalPaginasCompletos = computed(() =>
    Math.max(1, Math.ceil(this.paquetesCompletos().length / ITEMS_POR_PAGINA))
  );

  readonly paquetesCompletosPaginados = computed(() => {
    const pagina = this.paginaActualCompletos();
    const inicio = (pagina - 1) * ITEMS_POR_PAGINA;
    return this.paquetesCompletos().slice(inicio, inicio + ITEMS_POR_PAGINA);
  });

  readonly totalPaginasFinalizados = computed(() =>
    Math.max(1, Math.ceil(this.paquetesFinalizados().length / ITEMS_POR_PAGINA))
  );

  readonly paquetesFinalizadosPaginados = computed(() => {
    const pagina = this.paginaActualFinalizados();
    const inicio = (pagina - 1) * ITEMS_POR_PAGINA;
    return this.paquetesFinalizados().slice(inicio, inicio + ITEMS_POR_PAGINA);
  });

  // ─────────────────────────────────────────────────────────────
  // Ciclo de vida
  // ─────────────────────────────────────────────────────────────

  ngOnInit() {
    this.loadPerfil();
    this.loadPaquetesPanel();
  }

  // ─────────────────────────────────────────────────────────────
  // Carga de datos (una sola llamada para completos + finalizados)
  // ─────────────────────────────────────────────────────────────

  loadPerfil() {
    this.usuarioService.getPerfil().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (usuario) => this.usuario.set(usuario),
      error: (err) => console.error('Error al cargar perfil:', err),
    });
  }

  loadPaquetesPanel() {
    this.loadingCompletos.set(true);
    this.loadingFinalizados.set(true);
    this.errorCompletos.set(null);
    this.errorFinalizados.set(null);

    this.paquetePublicadoService
      .getAllPaquetes(false)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (paquetes) => {
          const activos = paquetes.filter((p) => !p.archivado);

          const completos = activos.filter((p) => {
            const nombre = p.estado?.nombre?.toLowerCase();
            return nombre === 'completo' || nombre === 'confirmado';
          });
          const finalizados = activos.filter((p) => {
            const nombre = p.estado?.nombre?.toLowerCase();
            return nombre === 'recibido' || nombre === 'cancelado';
          });

          this.paquetesCompletos.set(completos);
          this.paquetesFinalizados.set(finalizados);

          const maxPagCompletos = Math.max(1, Math.ceil(completos.length / ITEMS_POR_PAGINA));
          if (this.paginaActualCompletos() > maxPagCompletos) {
            this.paginaActualCompletos.set(maxPagCompletos);
          }

          const maxPagFinalizados = Math.max(1, Math.ceil(finalizados.length / ITEMS_POR_PAGINA));
          if (this.paginaActualFinalizados() > maxPagFinalizados) {
            this.paginaActualFinalizados.set(maxPagFinalizados);
          }

          this.loadingCompletos.set(false);
          this.loadingFinalizados.set(false);
        },
        error: (err) => {
          console.error('Error al cargar paquetes del panel:', err);
          this.errorCompletos.set('No se pudieron cargar los paquetes que requieren atención.');
          this.errorFinalizados.set('No se pudieron cargar los paquetes finalizados.');
          this.loadingCompletos.set(false);
          this.loadingFinalizados.set(false);
        },
      });
  }

  loadPaquetesCompletos() {
    this.loadPaquetesPanel();
  }

  loadPaquetesFinalizados() {
    this.loadPaquetesPanel();
  }

  // ─────────────────────────────────────────────────────────────
  // Paginación
  // ─────────────────────────────────────────────────────────────

  cambiarPaginaCompletos(pagina: number) {
    const total = this.totalPaginasCompletos();
    if (pagina < 1 || pagina > total) return;
    this.paginaActualCompletos.set(pagina);
    this.seccionCompletos?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  cambiarPagina(pagina: number) {
    const total = this.totalPaginasFinalizados();
    if (pagina < 1 || pagina > total) return;
    this.paginaActualFinalizados.set(pagina);
    this.seccionFinalizados?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ─────────────────────────────────────────────────────────────
  // Helpers de estado para items finalizados
  // ─────────────────────────────────────────────────────────────

  esRecibido(paquete: PaquetePublicado): boolean {
    return paquete.estado?.nombre?.toLowerCase() === 'recibido';
  }

  esCancelado(paquete: PaquetePublicado): boolean {
    return paquete.estado?.nombre?.toLowerCase() === 'cancelado';
  }

  getBadgeClaseEstado(paquete: PaquetePublicado): string {
    if (this.esRecibido(paquete)) return 'bg-green-100 text-green-700';
    if (this.esCancelado(paquete)) return 'bg-red-100 text-red-700';
    return 'bg-gray-100 text-gray-600';
  }

  // ─────────────────────────────────────────────────────────────
  // Exportaciones Excel
  // ─────────────────────────────────────────────────────────────

  descargarPlanillaFabrica(id: number | undefined) {
    if (!id) return;
    this.paquetePublicadoService.exportarFabrica(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `reporte_proveedor_${id}.xlsx`;
        a.click();
        window.URL.revokeObjectURL(url);
      },
      error: () => this.toastService.error('Error al descargar el reporte del proveedor.'),
    });
  }

  descargarPlanillaLogistica(id: number | undefined) {
    if (!id) return;
    this.paquetePublicadoService.exportarLogistica(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `hoja_de_ruta_${id}.xlsx`;
        a.click();
        window.URL.revokeObjectURL(url);
      },
      error: () => this.toastService.error('Error al descargar la hoja de ruta.'),
    });
  }

  // ─────────────────────────────────────────────────────────────
  // Helpers de formato
  // ─────────────────────────────────────────────────────────────

  formatearFecha(fecha?: Date | string): string {
    if (!fecha) return 'N/A';
    return new Date(fecha).toLocaleDateString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }

  // ─────────────────────────────────────────────────────────────
  // Acciones de la AdminPaqueteCard
  // ─────────────────────────────────────────────────────────────

  confirmarPaquete(paquete: PaquetePublicado) {
    import('sweetalert2').then((Swal) => {
      Swal.default.fire({
        title: '¿Confirmar compra?',
        text: `Se confirmará la compra de "${paquete.paqueteBase?.nombre}" al fabricante.`,
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: 'Sí, confirmar',
        cancelButtonText: 'Cancelar',
      }).then((result) => {
        if (result.isConfirmed) {
          this.isProcesando.set(true);
          this.overlayTitulo.set('Confirmando compra...');
          this.overlayMensajes.set(['Confirmando compra con fabricante...', 'Notificando compradores...']);
          this.paquetePublicadoService.confirmarCompra(paquete.id_paquete_publicado!).pipe(
            finalize(() => this.isProcesando.set(false)),
            takeUntilDestroyed(this.destroyRef)
          ).subscribe({
            next: () => {
              this.toastService.success('Compra confirmada con éxito');
              this.loadPaquetesPanel();
            },
            error: () => this.toastService.error('Error al confirmar la compra'),
          });
        }
      });
    });
  }

  reembolsarPaquete(paquete: PaquetePublicado) {
    import('sweetalert2').then((Swal) => {
      Swal.default.fire({
        title: '¿Cancelar y Reembolsar?',
        text: 'ESTO DEVOLVERÁ EL DINERO A TODOS LOS USUARIOS. Acción irreversible.',
        icon: 'error',
        showCancelButton: true,
        confirmButtonColor: 'var(--error)',
        confirmButtonText: 'SÍ, REEMBOLSAR',
        cancelButtonText: 'No, volver',
      }).then((result) => {
        if (result.isConfirmed) {
          this.isProcesando.set(true);
          this.overlayTitulo.set('Cancelando paquete...');
          this.overlayMensajes.set(['Procesando reembolsos...', 'Enviando mails de reembolso...']);
          this.paquetePublicadoService.cancelarPaquete(paquete.id_paquete_publicado!).pipe(
            finalize(() => this.isProcesando.set(false)),
            takeUntilDestroyed(this.destroyRef)
          ).subscribe({
            next: () => {
              this.toastService.success('Paquete cancelado y reembolsos procesados');
              this.loadPaquetesPanel();
            },
            error: () => this.toastService.error('Error al procesar el reembolso'),
          });
        }
      });
    });
  }

  duplicarPaquete(paquete: PaquetePublicado) {
    this.isProcesando.set(true);
    this.overlayTitulo.set('Duplicando paquete...');
    this.overlayMensajes.set(['Copiando datos del paquete...', 'Replicando productos...']);
    this.paquetePublicadoService.duplicarPaquete(paquete.id_paquete_publicado!).pipe(
      finalize(() => this.isProcesando.set(false)),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: () => {
        this.toastService.success('Publicación duplicada con éxito');
        this.loadPaquetesCompletos();
      },
      error: () => this.toastService.error('Error al duplicar la publicación'),
    });
  }

  archivarPaquete(paquete: PaquetePublicado) {
    const nuevoEstado = !paquete.archivado;
    import('sweetalert2').then((Swal) => {
      Swal.default.fire({
        title: `¿${nuevoEstado ? 'Archivar' : 'Desarchivar'} paquete?`,
        text: `El paquete "${paquete.paqueteBase?.nombre || paquete.nombre}" ${nuevoEstado ? 'se ocultará de' : 'volverá a'} esta lista.`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: nuevoEstado ? 'Sí, archivar' : 'Sí, desarchivar',
        cancelButtonText: 'Cancelar',
        confirmButtonColor: 'var(--brand-secondary)',
      }).then((result) => {
        if (result.isConfirmed) {
          this.isProcesando.set(true);
          this.overlayTitulo.set(`${nuevoEstado ? 'Archivando' : 'Desarchivando'} paquete...`);
          this.overlayMensajes.set(['Actualizando estado...']);
          this.paquetePublicadoService.archivarPaquete(paquete.id_paquete_publicado!, nuevoEstado).pipe(
            finalize(() => this.isProcesando.set(false)),
            takeUntilDestroyed(this.destroyRef)
          ).subscribe({
            next: () => {
              this.toastService.success(`Paquete ${nuevoEstado ? 'archivado' : 'desarchivado'} con éxito`);
              this.loadPaquetesFinalizados();
            },
            error: () =>
              this.toastService.error(`Error al ${nuevoEstado ? 'archivar' : 'desarchivar'} el paquete`),
          });
        }
      });
    });
  }

  navigateToPublicacionDetalle(paquete: PaquetePublicado) {
    this.router.navigate(['/admin/administrar-publicacion', paquete.id_paquete_publicado]);
  }

  // ─────────────────────────────────────────────────────────────
  // Navegaciones
  // ─────────────────────────────────────────────────────────────

  navigateToAdminProducts() { this.router.navigate(['/admin/administrar-productos']); }
  navigateToAdminPackages() { this.router.navigate(['/admin/administrar-paquetes']); }
  navigateToAdminPublicaciones() { this.router.navigate(['/admin/administrar-publicaciones']); }
  navigateToAdminTemplates() { this.router.navigate(['/admin/administrar-plantillas']); }
  navigateToAdminPostPackages() { this.router.navigate(['/admin/publicar-paquete']); }
  crearProducto() { this.router.navigate(['/admin/crear-producto']); }
  crearPaquete() { this.router.navigate(['/admin/crear-paquete']); }
  navigateToImportarProductos() { this.router.navigate(['/admin/importar-productos']); }
}
