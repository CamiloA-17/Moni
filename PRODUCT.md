# Moni — finanzas personales

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React y TypeScript. Vite para desarrollo y compilación. Tailwind CSS para estilos por utilidades y componentes Magic UI para cifras y tarjetas. Datos locales exportables.

## Users

Una persona que quiere controlar su presupuesto mensual mientras aprovecha el plazo de pago de Nu y Rappi, y que también paga con efectivo y transferencias.

## Product Purpose

Registrar cada compra en el mes en que ocurrió, mostrar cuánto presupuesto queda, organizar las obligaciones por mes de vencimiento y distinguir el dinero líquido del ahorro protegido.

## Positioning

El consumo y el pago de una tarjeta son dos eventos distintos: el primero reduce el presupuesto del mes de compra; el segundo reduce una obligación y el saldo de una cuenta, sin duplicar el gasto.

## Operating Context

Uso frecuente desde el teléfono. Importes en pesos colombianos. Las fechas de corte y pago de Nu y Rappi son configurables y las fechas estimadas se pueden corregir con el extracto.

## Capabilities and Constraints

- Presupuesto mensual recurrente con ajuste por mes.
- Registrar compras por fecha, categoría y medio de pago.
- Mostrar vencimientos, pagos parciales y saldos de cuenta, efectivo y ahorros.
- Mover dinero entre bolsillos y registrar ingresos.
- Navegar entre meses sin mezclar consumo ni pagos.
- PWA instalable, funcional sin conexión después de la primera carga y con datos locales exportables.
- Conciliar los saldos de los bolsillos y las tarjetas a una fecha determinada conservando el historial.

## Brand Commitments

Interfaz en español, adaptable a móvil y escritorio, en modo oscuro.

## Product Principles

- Una compra cuenta una sola vez en el presupuesto del mes de compra.
- Las obligaciones se muestran por fecha de vencimiento y se reducen al registrar pagos.
- Los saldos representan dinero real; la disponibilidad para gastar también considera deudas pendientes.
- La configuración inicial debe permitir que cada persona ingrese sus propios saldos.
