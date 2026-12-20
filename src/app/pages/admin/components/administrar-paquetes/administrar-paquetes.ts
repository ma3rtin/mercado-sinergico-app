import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, map, switchMap } from 'rxjs/operators';
import Swal from 'sweetalert2';

// Models
import { PaqueteBase } from '@app/models/PaquetesInterfaces/PaqueteBase';

// Services
import { PaqueteBaseService } from '@app/services/paquete/paquete-base.service';
import { ToastService } from '@app/services/toast/toast.service';

// Shared Components
import { ButtonComponent } from '@app/shared/botones/buttonComponent';
import { IconComponent } from '@app/shared/icono/icono';
import { BackButtonComponent } from '@app/shared/back-button/back-button';
import { PaginationComponent } from '@app/shared/paginacion/paginacion';
import { TipoBadgeComponent } from '@app/tipo-badge/tipo-badge';
import { LoaderComponent } from '@app/shared/loader/loader';
import { LoadingOverlay } from '@app/shared/loading-overlay/loading-overlay';

@Component({
  selector: 'app-administrar-paquetes',
  standalone: true,
  imports: [
    CommonModule,
    ButtonComponent,
    IconComponent,
    BackButtonComponent,
    PaginationComponent,
    TipoBadgeComponent,
    LoaderComponent,
    LoadingOverlay,
  ],
  templateUrl: './administrar-paquetes.html',
})
export class AdministrarPaquetesComponent implements OnInit {
  private baseService = inject(PaqueteBaseService);
  private toast = inject(ToastService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  private readonly recargar$ = new Subject<void>();
  private readonly busqueda$ = new Subject<string>();

  // States
  paquetesBase = signal<PaqueteBase[]>([]);
  totalPaquetes = signal(0);
  searchTerm = signal('');
  isLoading = signal(true);
  isDuplicando = signal(false);
  isArchivando = signal(false);
  currentPage = signal(1);
  itemsPerPage = signal(12); // Múltiplo de 1, 2 y 3 columnas (sin cards huérfanas)
  mostrarArchivados = signal(false);

  ngOnInit(): void {
    this.recargar$
      .pipe(
        switchMap(() => {
          this.isLoading.set(true);
          return this.baseService
            .getPaquetesPaginados(
              this.currentPage(),
              this.itemsPerPage(),
              { search: this.searchTerm().trim() || undefined },
              this.mostrarArchivados()
            )
            .pipe(
              map((res) => ({ ok: true as const, res })),
              catchError(() => of({ ok: false as const }))
            );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((result) => {
        this.isLoading.set(false);
        if (!result.ok) {
          this.toast.error('Error al cargar paquetes base');
          return;
        }
        const { paquetes, total } = result.res;
        const maxPage = Math.max(1, Math.ceil(total / this.itemsPerPage()));
        if (total > 0 && this.currentPage() > maxPage) {
          this.currentPage.set(maxPage);
          this.loadData();
          return;
        }
        this.paquetesBase.set(paquetes);
        this.totalPaquetes.set(total);
      });

    this.busqueda$
      .pipe(
        debounceTime(300),
        map((term) => term.trim()),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => {
        this.currentPage.set(1);
        this.loadData();
      });

    this.loadData();
  }

  onSearchInput(term: string): void {
    this.searchTerm.set(term);
    this.busqueda$.next(term);
  }

  toggleMostrarArchivados(): void {
    this.mostrarArchivados.update((v) => !v);
    this.currentPage.set(1);
    this.loadData();
  }

  onPageChange(page: number): void {
    this.currentPage.set(page);
    this.loadData();
  }

  onItemsPerPageChange(limit: number): void {
    this.itemsPerPage.set(limit);
  }

  loadData(): void {
    this.recargar$.next();
  }

  // --- Acciones Paquete Base ---

  crearPaqueteBase(): void {
    this.router.navigate(['/admin/crear-paquete']);
  }

  editarPaqueteBase(paquete: PaqueteBase): void {
    this.router.navigate(['/admin/editar-paquete-base', paquete.id_paquete_base]);
  }

  duplicarPaqueteBase(paquete: PaqueteBase): void {
    Swal.fire({
      title: '¿Duplicar paquete base?',
      text: `Se creará una copia de "${paquete.nombre}".`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Duplicar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#2E608C',
      cancelButtonColor: '#9ca3af',
    }).then((result) => {
      if (result.isConfirmed) {
        this.isDuplicando.set(true);
        this.baseService
          .duplicarPaquete(paquete.id_paquete_base!)
          .subscribe({
            next: () => {
              this.toast.success('Paquete base duplicado con éxito');
              this.loadData();
            },
            error: () => {
              this.toast.error('No se pudo duplicar el paquete base');
            },
          })
          .add(() => this.isDuplicando.set(false));
      }
    });
  }

  archivarPaqueteBase(paquete: PaqueteBase): void {
    const nuevoEstado = !paquete.archivado;
    const accion = nuevoEstado ? 'archivar' : 'desarchivar';

    Swal.fire({
      title: `¿${nuevoEstado ? 'Archivar' : 'Desarchivar'} paquete base?`,
      text: `Se cambiará el estado de "${paquete.nombre}".`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: nuevoEstado ? 'Archivar' : 'Desarchivar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#2E608C',
      cancelButtonColor: '#9ca3af',
    }).then((result) => {
      if (result.isConfirmed) {
        this.isArchivando.set(true);
        this.baseService
          .archivarPaquete(paquete.id_paquete_base!, nuevoEstado)
          .subscribe({
            next: () => {
              this.toast.success(
                `Paquete base ${nuevoEstado ? 'archivado' : 'desarchivado'} correctamente`
              );
              this.loadData();
            },
            error: () => {
              this.toast.error(`No se pudo ${accion} el paquete base`);
            },
          })
          .add(() => this.isArchivando.set(false));
      }
    });
  }

  publicarPaquete(paquete: PaqueteBase): void {
    this.router.navigate(['/admin/publicar-paquete'], {
      queryParams: { baseId: paquete.id_paquete_base },
    });
  }

  volverAlPerfil(): void {
    this.router.navigate(['/admin/perfil']);
  }

  // --- Helpers ---
  getImagenUrl(paquete: PaqueteBase | undefined): string {
    if (!paquete) return '/assets/images/placeholder-product.png';
    return paquete.imagen_url || '/assets/images/placeholder-product.png';
  }
}
