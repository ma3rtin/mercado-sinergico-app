import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NgIconsModule } from '@ng-icons/core';
import { RegistrarseComponent } from './registrarse';
import { UsuarioService } from '../../services/usuario/usuario.service';
import { AuthService } from '../../services/auth/auth.service';
import { ToastService } from '@app/services/toast/toast.service';

describe('RegistrarseComponent', () => {
  let component: RegistrarseComponent;
  let fixture: ComponentFixture<RegistrarseComponent>;
  let mockUsuarioService: {
    register: ReturnType<typeof vi.fn>;
    reenviarVerificacion: ReturnType<typeof vi.fn>;
  };
  let mockToastService: {
    success: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    delete (window as unknown as Record<string, unknown>)['onRecaptchaSuccess'];
    document
      .querySelectorAll('script[src*="recaptcha"]')
      .forEach((script) => script.remove());

    mockUsuarioService = {
      register: vi.fn(),
      reenviarVerificacion: vi.fn(),
    };
    mockToastService = {
      success: vi.fn(),
      error: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [RegistrarseComponent, NgIconsModule.withIcons({})],
      providers: [
        provideRouter([]),
        { provide: UsuarioService, useValue: mockUsuarioService },
        { provide: AuthService, useValue: {} },
        { provide: ToastService, useValue: mockToastService },
      ],
    });

    fixture = TestBed.createComponent(RegistrarseComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('no debe renderizar widget ni inyectar script de reCAPTCHA ni definir control en el formulario', () => {
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.g-recaptcha')).toBeNull();
    expect(compiled.querySelector('[data-sitekey]')).toBeNull();
    expect(document.querySelector('script[src*="recaptcha"]')).toBeNull();
    expect((window as unknown as Record<string, unknown>)['onRecaptchaSuccess']).toBeUndefined();
    expect(component.form.get('recaptcha')).toBeNull();
  });

  it('debería enviar el registro válido sin token de captcha y marcar registroExitoso', () => {
    mockUsuarioService.register.mockReturnValue(
      of({ message: 'Registro exitoso. Revisá tu correo para activar tu cuenta.' })
    );

    component.form.setValue({
      nombre: 'Julián',
      apellido: 'Pérez',
      email: 'julian@example.com',
      fecha_nac: '1995-05-10',
      telefono: '1155667788',
      password: 'Password1',
      confirmPassword: 'Password1',
    });

    component.onSubmit();

    expect(component.form.valid).toBe(true);
    expect(mockUsuarioService.register).toHaveBeenCalledTimes(1);
    const payload = mockUsuarioService.register.mock.calls[0][0];
    expect(payload).not.toHaveProperty('recaptcha');
    expect(payload).toMatchObject({
      email: 'julian@example.com',
      nombre: 'Julián',
      telefono: '1155667788',
      fecha_nac: '1995-05-10',
      rolId: 1,
    });
    expect(component.registroExitoso()).toBe(true);
    expect(component.emailRegistrado()).toBe('julian@example.com');
    expect(component.loading()).toBe(false);
    expect(mockToastService.success).toHaveBeenCalledWith(
      'Registro exitoso. Revisá tu correo para activar tu cuenta.',
      'Éxito'
    );
  });

  it('no debería enviar el registro si las contraseñas no coinciden', () => {
    component.form.setValue({
      nombre: 'Julián',
      apellido: 'Pérez',
      email: 'julian@example.com',
      fecha_nac: '1995-05-10',
      telefono: '',
      password: 'Password1',
      confirmPassword: 'Password2',
    });

    component.onSubmit();

    expect(component.form.errors).toEqual({ mismatch: true });
    expect(mockUsuarioService.register).not.toHaveBeenCalled();
    expect(mockToastService.error).toHaveBeenCalledWith(
      'Por favor completá correctamente el formulario',
      'Error'
    );
  });

  it('debería apagar loading y mostrar el error del backend si falla el registro', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockUsuarioService.register.mockReturnValue(
      throwError(() => ({
        status: 429,
        error: { error: 'Demasiados intentos. Intentá de nuevo en 15 minutos.' },
      }))
    );

    component.form.setValue({
      nombre: 'Julián',
      apellido: 'Pérez',
      email: 'julian@example.com',
      fecha_nac: '1995-05-10',
      telefono: '1155667788',
      password: 'Password1',
      confirmPassword: 'Password1',
    });

    component.onSubmit();

    expect(component.loading()).toBe(false);
    expect(component.registroExitoso()).toBe(false);
    expect(mockToastService.error).toHaveBeenCalledWith(
      'Demasiados intentos. Intentá de nuevo en 15 minutos.',
      'Error'
    );
    errorSpy.mockRestore();
  });
});
