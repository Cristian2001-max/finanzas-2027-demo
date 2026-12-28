# Finanzas 2027 Colombia — Demo Interactivo (Individual & Pareja)

Aplicación web interactiva FastAPI + SQLite + SPA moderno (sin dependencias frontend externas) diseñada para gestionar ahorro individual y finanzas en pareja en Colombia 2027 (`COP` / `USD` / `BRL`).

## Cómo ejecutar

```powershell
cd C:\Users\Usuario\.gemini\antigravity\scratch\finanzas-2027-demo
C:\Users\Usuario\.gemini\antigravity\scratch\asistente-local\.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 8087
```

Abrir en el navegador: `http://127.0.0.1:8087`

## Pruebas automatizadas

```powershell
C:\Users\Usuario\.gemini\antigravity\scratch\asistente-local\.venv\Scripts\python.exe -m pytest -v tests/test_finanzas.py
```
