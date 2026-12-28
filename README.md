# Finanzas 2027 Colombia — Demo Interactivo (Individual & Pareja)

Aplicación web interactiva FastAPI + SQLite + SPA moderno (sin dependencias frontend externas) diseñada para gestionar ahorro individual y finanzas en pareja en Colombia 2027 (`COP` / `USD` / `BRL`).

## Cómo ejecutar

```powershell
cd C:\Users\Usuario\.gemini\antigravity\scratch\finanzas-2027-demo
C:\Users\Usuario\.gemini\antigravity\scratch\asistente-local\.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 8087
```

Abrir en el navegador: `http://127.0.0.1:8087`

## Versión Estática (GitHub Pages)

El archivo raíz `index.html` incluye el motor financiero completo portado a JavaScript puro (`js/seed-data.js`, `js/finance-engine.js`, `js/local-api.js`) con persistencia en `localStorage`, exportación/importación JSON/CSV local y rutas relativas (`./...`) listas para GitHub Pages:

- Demo en vivo: `https://cristian2001-max.github.io/finanzas-2027-demo/`

## Pruebas automatizadas

```powershell
C:\Users\Usuario\.gemini\antigravity\scratch\asistente-local\.venv\Scripts\python.exe -m pytest -v tests/test_finanzas.py
```
