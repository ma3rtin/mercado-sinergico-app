# 🛍️ Mercado Sinérgico - App

Aplicación web de **Mercado Sinérgico**, donde los usuarios pueden explorar productos, unirse a compras colectivas y acceder a descuentos por volumen.  
La plataforma gestiona los pedidos y coordina los envíos desde los fabricantes hasta cada usuario.

---

## 🚀 Stack Tecnológico

![Node.js](https://img.shields.io/badge/Node.js-22.x-339933?logo=node.js&logoColor=white)
![Angular](https://img.shields.io/badge/Angular-20.x-red?logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-blue?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.x-06B6D4?logo=tailwindcss&logoColor=white)
![RxJS](https://img.shields.io/badge/RxJS-7.x-purple?logo=reactivex&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-12.x-orange?logo=firebase&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-3.x-6E9F18?logo=vitest&logoColor=white)

---

## ⚙️ Instalación y configuración

### Requisitos previos
- **Node.js 22.x** (ver `.node-version` y `engines` en `package.json`)
- **npm >= 10**

### 1. Clonar el repositorio
```bash
git clone https://github.com/ma3rtin/mercado-sinergico-app.git
cd mercado-sinergico-app
```

### 2. Instalar dependencias
```bash
npm install
```

### 3. Ejecutar la aplicación
```bash
npm start
```

La app estará disponible en `http://localhost:4200`.

### 4. Comandos útiles
```bash
# Tests unitarios (Vitest)
npx vitest run

# Linter (ESLint)
npm run lint:check

# Build de producción
npm run build
```

---

## 🧠 Descripción general

- Frontend construido con **Angular 20** (zoneless, standalone components y signals) y **Tailwind CSS 4**.
- Integración con **Firebase 12** (`@angular/fire` 20) para autenticación.
- Comunicación con la API para gestión de productos, variantes, paquetes y compras colectivas.
