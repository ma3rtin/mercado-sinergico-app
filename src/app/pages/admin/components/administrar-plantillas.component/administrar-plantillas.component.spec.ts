import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgIconsModule } from '@ng-icons/core';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { AdministrarPlantillasComponent } from './administrar-plantillas.component';
import { PlantillaService } from '@app/services/plantilla/plantilla.service';
import { ToastService } from '@app/services/toast/toast.service';
import { Router } from '@angular/router';

describe('AdministrarPlantillasComponent (paginación y ordenamiento)', () => {
  let component: AdministrarPlantillasComponent;
  let fixture: ComponentFixture<AdministrarPlantillasComponent>;

  const plantillasMock = Array.from({ length: 15 }, (_, i) => ({
    id: i + 1,
    nombre: `Plantilla ${String(i + 1).padStart(2, '0')}`,
    caracteristicas: [],
  }));

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdministrarPlantillasComponent, NgIconsModule.withIcons({})],
      providers: [
        { provide: PlantillaService, useValue: { getPlantillas: vi.fn().mockReturnValue(of(plantillasMock)) } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } },
        { provide: Router, useValue: { navigate: vi.fn() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AdministrarPlantillasComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
  });

  it('pagina de a 12 plantillas y permite pasar a página 2', () => {
    expect(component.paginatedPlantillas().length).toBe(12);
    component.onPageChange(2);
    expect(component.paginatedPlantillas().length).toBe(3);
  });

  it('el selector de ordenamiento ordena Z-A y resetea a página 1', () => {
    component.onPageChange(2);
    const select: HTMLSelectElement = fixture.nativeElement.querySelector('select');
    select.value = 'desc';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(component.currentPage()).toBe(1);
    expect(component.paginatedPlantillas()[0].nombre).toBe('Plantilla 15');
  });
});
