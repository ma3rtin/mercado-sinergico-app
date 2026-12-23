import { Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { catchError, timeout, map } from 'rxjs/operators';
import { PaqueteBase } from '@app/models/PaquetesInterfaces/PaqueteBase';
import { ApiService } from '../api.service';
import { Producto } from '@app/models/ProductosInterfaces/Producto';

export type PaqueteBaseUpdatePayload = Omit<PaqueteBase, 'productos'> & {
  productos?: number[];
};

@Injectable({ providedIn: 'root' })
export class PaqueteBaseService extends ApiService {
  createPaquete(data: FormData): Observable<PaqueteBase> {
    return this.post<PaqueteBase>('paquetes-base', data).pipe(
      timeout(60000),
      catchError((error) => {
        console.error('Error en PaqueteBaseService.createPaquete:', error);
        return throwError(() => error);
      })
    );
  }

  updatePaquete(paquete: PaqueteBaseUpdatePayload): Observable<PaqueteBase> {
    const { id_paquete_base, ...body } = paquete;
    return this.put<PaqueteBase>(
      `paquetes-base/${id_paquete_base}`,
      body
    ).pipe(
      timeout(60000),
      map((response) => response),
      catchError((error) => {
        console.error('Error en PaqueteBaseService.updatePaquete:', error);
        return throwError(() => error);
      })
    );
  }

  deletePaquete(id: number): Observable<PaqueteBase> {
    return this.delete<PaqueteBase>(`paquetes-base/${id}`).pipe(
      timeout(60000),
      map((response) => response),
      catchError((error) => {
        console.error('Error en PaqueteBaseService.deletePaquete:', error);
        return throwError(() => error);
      })
    );
  }

  agregarProductos(
    paqueteBaseId: number,
    productosId: number[]
  ): Observable<PaqueteBase> {
    return this.post<PaqueteBase>(`paquetes-base/${paqueteBaseId}/productos`, {
      productosId,
    }).pipe(
      timeout(60000),
      map((response) => response),
      catchError((error) => {
        console.error('Error en PaqueteBaseService.agregarProductos:', error);
        return throwError(() => error);
      })
    );
  }

  getPaquetes(includeArchived = false): Observable<PaqueteBase[]> {
    const url = includeArchived ? 'paquetes-base?includeArchived=true' : 'paquetes-base';
    return this.get<PaqueteBase[]>(url).pipe(
      timeout(60000),
      catchError((error) => {
        console.error('Error en PaqueteBaseService.getPaquetes:', error);
        return throwError(() => error);
      })
    );
  }

  archivarPaquete(id: number, archivado: boolean): Observable<PaqueteBase> {
    return this.patch<PaqueteBase>(`paquetes-base/${id}/archivar`, { archivado }).pipe(
      timeout(60000),
      catchError((error) => {
        console.error('Error en PaqueteBaseService.archivarPaquete:', error);
        return throwError(() => error);
      })
    );
  }

  getProductosByPaqueteBase(paqueteBaseId: number): Observable<Producto[]> {
    return this.get<Producto[]>(`paquetes-base/${paqueteBaseId}/productos`).pipe(
      timeout(60000),
      catchError((error) => {
        console.error('❌ Error en PaqueteBaseService.getProductosByPaquete:', error);
        return throwError(() => error);
      })
    );
  }

  duplicarPaquete(id: number): Observable<PaqueteBase> {
    return this.post<PaqueteBase>(`paquetes-base/${id}/duplicar`, {}).pipe(
      timeout(60000),
      catchError((error) => {
        console.error('Error en PaqueteBaseService.duplicarPaquete:', error);
        return throwError(() => error);
      })
    );
  }
}
