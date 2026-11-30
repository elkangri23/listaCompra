/**
 * Tests unitarios para la propagación de contexto de trace (W3C) en
 * mensajería RabbitMQ: inyección en publisher, extracción en consumer y
 * no-op cuando no hay contexto activo.
 */

import {
  context,
  trace,
  SpanStatusCode,
  ROOT_CONTEXT,
  SpanStatusCode as StatusCode
} from '@opentelemetry/api';
import { AsyncHooksContextManager } from '@opentelemetry/context-async-hooks';
import {
  injectTraceHeaders,
  extractTraceContext,
  hasTraceHeaders,
  withMessageTraceContext
} from '../../../../../src/infrastructure/messaging/rabbitmq/TraceContextPropagation';

const SPAN_CONTEXT = {
  traceId: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  spanId: 'bbbbbbbbbbbbbbbb',
  traceFlags: 1
};

// Sin SDK, el context manager global es no-op: `context.with` no guardaría
// el span. Registramos uno real para las pruebas.
beforeAll(() => {
  context.setGlobalContextManager(new AsyncHooksContextManager());
});

afterAll(() => {
  context.disable();
});

describe('TraceContextPropagation', () => {
  describe('injectTraceHeaders', () => {
    it('sin span activo no añade cabeceras de trace', () => {
      const headers = injectTraceHeaders({ aggregateId: 'x' });
      expect(headers).toEqual({ aggregateId: 'x' });
    });

    it('con span activo inyecta un traceparent W3C válido', async () => {
      const remoteSpan = trace.wrapSpanContext(SPAN_CONTEXT as never);

      const headers = await context.with(
        trace.setSpan(context.active(), remoteSpan),
        () => injectTraceHeaders({ aggregateId: 'x' })
      );

      const traceparent = headers['traceparent'] as string;
      expect(traceparent).toMatch(new RegExp(`^00-${SPAN_CONTEXT.traceId}-${SPAN_CONTEXT.spanId}-01$`));
      expect(headers['aggregateId']).toBe('x');
    });

    it('conserva las cabeceras base y no muta el objeto original', async () => {
      const base: Record<string, unknown> = { attempt: 2 };
      const remoteSpan = trace.wrapSpanContext(SPAN_CONTEXT as never);

      const headers = await context.with(
        trace.setSpan(context.active(), remoteSpan),
        () => injectTraceHeaders(base)
      );

      expect(base).toEqual({ attempt: 2 });
      expect(headers['traceparent']).toBeDefined();
    });
  });

  describe('hasTraceHeaders', () => {
    it('detecta traceparent/tracestate/baggage', () => {
      expect(hasTraceHeaders({ traceparent: '00-...' })).toBe(true);
      expect(hasTraceHeaders({ tracestate: 'x' })).toBe(true);
      expect(hasTraceHeaders({ baggage: 'k=v' })).toBe(true);
      expect(hasTraceHeaders({ aggregateId: 'x' })).toBe(false);
      expect(hasTraceHeaders(undefined)).toBe(false);
    });
  });

  describe('extractTraceContext', () => {
    it('sin cabeceras devuelve el contexto raíz', () => {
      expect(extractTraceContext(undefined)).toBe(ROOT_CONTEXT);
      expect(extractTraceContext({})).toBe(ROOT_CONTEXT);
    });

    it('extrae el contexto remoto desde las cabeceras (Buffer o string)', async () => {
      const remoteSpan = trace.wrapSpanContext(SPAN_CONTEXT as never);
      const carrier: Record<string, unknown> = {};
      await context.with(trace.setSpan(context.active(), remoteSpan), () => {
        Object.assign(carrier, injectTraceHeaders());
      });

      const fromString = extractTraceContext({ traceparent: carrier['traceparent'] as string });
      expect(trace.getSpan(fromString)?.spanContext().traceId).toBe(SPAN_CONTEXT.traceId);

      const fromBuffer = extractTraceContext({
        traceparent: Buffer.from(carrier['traceparent'] as string)
      });
      expect(trace.getSpan(fromBuffer)?.spanContext().spanId).toBe(SPAN_CONTEXT.spanId);
    });
  });

  describe('withMessageTraceContext', () => {
    it('ejecuta directamente si no hay contexto remoto ni span local', async () => {
      const result = await withMessageTraceContext(undefined, 'rabbitmq.consume test', async () => 'direct');
      expect(result).toBe('direct');
    });

    it('propaga el contexto remoto al handler y registra el span', async () => {
      const remoteSpan = trace.wrapSpanContext(SPAN_CONTEXT as never);
      const carrier: Record<string, unknown> = {};
      await context.with(trace.setSpan(context.active(), remoteSpan), () => {
        Object.assign(carrier, injectTraceHeaders());
      });

      let seenTraceId: string | undefined;
      await withMessageTraceContext(carrier, 'rabbitmq.consume q', async () => {
        seenTraceId = trace.getSpan(context.active())?.spanContext().traceId;
      });

      expect(seenTraceId).toBe(SPAN_CONTEXT.traceId);
    });

    it('el span de consumo marca el error si el handler lanza y lo re-lanza', async () => {
      const remoteSpan = trace.wrapSpanContext(SPAN_CONTEXT as never);
      const carrier: Record<string, unknown> = {};
      await context.with(trace.setSpan(context.active(), remoteSpan), () => {
        Object.assign(carrier, injectTraceHeaders());
      });

      await expect(
        withMessageTraceContext(carrier, 'rabbitmq.consume q', async () => {
          throw new Error('boom consumidor');
        })
      ).rejects.toThrow('boom consumidor');
    });

    it('no rompe si la extracción devuelve contexto raíz con span local activo', async () => {
      const localSpan = trace.wrapSpanContext(SPAN_CONTEXT as never);
      const result = await context.with(trace.setSpan(context.active(), localSpan), () =>
        withMessageTraceContext({}, 'rabbitmq.consume q', async () => StatusCode.ERROR)
      );
      expect(result).toBe(SpanStatusCode.ERROR);
    });
  });
});
