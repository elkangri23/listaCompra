/**
 * Propagación de contexto de trazas distribuidas (W3C Trace Context) por
 * mensajería (RabbitMQ).
 *
 * - Publisher: inyecta `traceparent`/`tracestate` en las cabeceras del
 *   mensaje a partir del span activo en el momento de publicar.
 * - Consumer: extrae el contexto remoto de las cabeceras, crea un span
 *   hijo de consumo y ejecuta el handler dentro de ese contexto, de modo
 *   que los logs (Logger.enrichMeta) y spans de la fase de consumo
 *   quedan correlacionados con la petición HTTP que originó el evento.
 *
 * Sin tracing habilitado la API de OpenTelemetry es no-op: se publica y
 * consume exactamente igual (cabeceras ausentes → ejecución directa).
 */

import {
  context,
  ROOT_CONTEXT,
  Span,
  SpanStatusCode,
  trace,
  type Context,
  type TextMapGetter,
  type TextMapSetter
} from '@opentelemetry/api';
import { W3CTraceContextPropagator } from '@opentelemetry/core';

const w3cPropagator = new W3CTraceContextPropagator();

const tracer = trace.getTracer('lista-compra-messaging');

/**
 * Getter para cabeceras de AMQP: los valores pueden venir como Buffer
 * (codificación utf8) o string plano.
 */
const amqpHeaderGetter: TextMapGetter<Record<string, unknown>> = {
  get(carrier, key) {
    const value = carrier?.[key];
    if (value === undefined || value === null) {
      return undefined;
    }
    return Buffer.isBuffer(value) ? value.toString('utf8') : String(value);
  },
  keys(carrier) {
    return carrier === undefined || carrier === null ? [] : Object.keys(carrier);
  }
};

const plainSetter: TextMapSetter<Record<string, unknown>> = {
  set(carrier, key, value) {
    if (carrier) {
      carrier[key] = value;
    }
  }
};

/**
 * Inyecta el contexto de trace activo (W3C traceparent/tracestate) en las
 * cabeceras que se enviarán con el mensaje. Devuelve el objeto de
 * cabeceras enriquecido (sin claves de trace si no hay span activo).
 */
export function injectTraceHeaders(
  base: Record<string, unknown> = {}
): Record<string, unknown> {
  const carrier: Record<string, unknown> = { ...base };
  w3cPropagator.inject(context.active(), carrier, plainSetter);
  return carrier;
}

/**
 * Indica si unas cabeceras contienen un contexto remoto propagado.
 */
export function hasTraceHeaders(headers?: Record<string, unknown>): boolean {
  if (!headers) {
    return false;
  }
  return 'traceparent' in headers || 'tracestate' in headers || 'baggage' in headers;
}

/**
 * Extrae el contexto remoto de las cabeceras del mensaje.
 */
export function extractTraceContext(headers?: Record<string, unknown>): Context {
  if (!hasTraceHeaders(headers)) {
    return ROOT_CONTEXT;
  }
  return w3cPropagator.extract(ROOT_CONTEXT, headers ?? {}, amqpHeaderGetter);
}

/**
 * Ejecuta `fn` dentro del contexto de trace extraído de las cabeceras,
 * creando un span hijo de consumo. Si no hay contexto remoto y no hay
 * span activo, ejecuta `fn` directamente (comportamiento previo).
 */
export async function withMessageTraceContext<T>(
  headers: Record<string, unknown> | undefined,
  spanName: string,
  fn: () => Promise<T>
): Promise<T> {
  const parent = extractTraceContext(headers);

  if (parent === ROOT_CONTEXT && !trace.getSpan(context.active())) {
    return fn();
  }

  return context.with(parent, () =>
    tracer.startActiveSpan(spanName, async (span: Span) => {
      try {
        const result = await fn();
        return result;
      } catch (error) {
        span.recordException(error as Error);
        span.setStatus({
          code: SpanStatusCode.ERROR,
          message: error instanceof Error ? error.message : String(error)
        });
        throw error;
      } finally {
        span.end();
      }
    })
  );
}
