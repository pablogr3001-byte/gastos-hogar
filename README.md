# Gastos del Hogar

App para Android e iOS para registrar los gastos de la casa por categoría, controlar cuentas fijas y cuotas, y ver en qué se va el dinero cada mes. Hecha con Expo (React Native). Los datos se guardan solo en el teléfono (SQLite).

## Qué hace (versión 1, en construcción)

- Registrar gastos: monto, fecha, categoría, comercio, medio de pago, nota y detalle de productos.
- Inicio: total del mes, comparación con el mes anterior, gasto por categoría, cuentas por pagar.
- Movimientos: búsqueda por comercio, producto o nota, y filtros por mes, categoría y medio de pago.
- Cuentas fijas con aviso el día anterior al vencimiento, y compras en cuotas con avance.
- Presupuesto mensual por categoría.
- Exportar a CSV (Excel / Google Sheets).
- Próximo: lectura de boletas desde foto (paso 3).

## Probar en el teléfono

```bash
npm install
npx expo start
```

Escanea el código QR con la app **Expo Go** (Android) o la cámara (iPhone).

### En el Mac, con dirección fija aunque cambies de red

```bash
npm run mac
```

Usa el nombre del Mac en la red (por ejemplo `exp://MacBook-Pro-de-Pablo.local:8082`, o
`http://MacBook-Pro-de-Pablo.local:8082` en Safari) en vez de la IP. Ese nombre funciona en la
wifi de la casa, en otra wifi o en el hotspot del iPhone, así que el enlace guardado en Expo Go y
en Safari sirve siempre. La terminal también muestra la IP de ese momento como respaldo, y la
actualiza sola si el Mac se cambia de red.

Usa el puerto 8082 porque el 8081 lo ocupa otra app en el Mac. Si el 8082 también está ocupado,
toma el siguiente libre y lo avisa en la terminal.

Si el nombre `.local` no abre en alguna red, usa `npm run mac:ip`: toma la IP actual y, si el Mac
cambia de red, reinicia Expo solo con la IP nueva para que el código QR quede al día.

## Estructura

- `src/app/` pantallas (Expo Router). `(tabs)/` son las 5 pestañas.
- `src/db/` base de datos: `schema.ts` (tablas y categorías iniciales) y `queries.ts` (consultas).
- `src/components/` componentes de interfaz.
- `src/lib/` formato de montos y fechas, recordatorios.
