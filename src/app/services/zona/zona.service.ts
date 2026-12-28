import { Injectable } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, throwError, timeout } from 'rxjs';
import { Zona } from '@app/models/ZonasInterfaces/Zona';
import { ApiService } from '@app/services/api.service';

@Injectable({ providedIn: 'root' })
export class ZonaService extends ApiService {
    private readonly endpoint = 'zonas';

    getZonas(): Observable<Zona[]> {
        return this.get<Zona[]>(this.endpoint).pipe(
            timeout(60000),
            catchError((error: HttpErrorResponse) => {
                console.error('Error en ZonaService.getZonas:', error);
                return throwError(() => error);
            })
        );
    }

    getZonaById(id: number): Observable<Zona> {
        return this.get<Zona>(`${this.endpoint}/${id}`).pipe(
            timeout(60000),
            catchError((error: HttpErrorResponse) => {
                console.error('Error en ZonaService.getZonaById:', error);
                return throwError(() => error);
            })
        );
    }

    createZona(zona: Zona): Observable<Zona> {
        return this.post<Zona>(this.endpoint, zona).pipe(
            timeout(60000),
            catchError((error: HttpErrorResponse) => {
                console.error('Error en ZonaService.createZona:', error);
                return throwError(() => error);
            })
        );
    }

    updateZona(id: number, zona: Zona): Observable<Zona> {
        return this.put<Zona>(`${this.endpoint}/${id}`, zona).pipe(
            timeout(60000),
            catchError((error: HttpErrorResponse) => {
                console.error('Error en ZonaService.updateZona:', error);
                return throwError(() => error);
            })
        );
    }

    deleteZona(id: number): Observable<void> {
        return this.delete<void>(`${this.endpoint}/${id}`).pipe(
            timeout(60000),
            catchError((error: HttpErrorResponse) => {
                console.error('Error en ZonaService.deleteZona:', error);
                return throwError(() => error);
            })
        );
    }

    asignarZonaAProducto(zonaId: number, productoId: number): Observable<Zona> {
        const url = `${this.endpoint}/${zonaId}/productos/${productoId}`;
        return this.put<Zona>(url, {}).pipe(
            timeout(60000),
            catchError((error: HttpErrorResponse) => {
                console.error('Error en ZonaService.asignarZonaAProducto:', error);
                return throwError(() => error);
            })
        );
    }
}
