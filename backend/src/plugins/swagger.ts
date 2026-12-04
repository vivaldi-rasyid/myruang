import fp from 'fastify-plugin';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { jsonSchemaTransform } from 'fastify-type-provider-zod';
import { config } from '../config.js';

/** OpenAPI 3 dihasilkan dari skema Zod di tiap route. UI: /docs · JSON: /docs/json */
export default fp(async (app) => {
  await app.register(swagger, {
    openapi: {
      openapi: '3.0.3',
      info: { title: 'MyRuang API', version: config.version, description: 'API pantau & booking ruangan kosong Telkom University. Semua error memakai bentuk `{ error: { code, message, details?, requestId } }`.' },
      servers: [{ url: '/' }],
      tags: [
        { name: 'health', description: 'Status layanan' },
        { name: 'auth' }, { name: 'rooms' }, { name: 'reservations' }, { name: 'reports' },
        { name: 'admin' }, { name: 'analytics' }, { name: 'notifications' }, { name: 'calendar' },
      ],
      components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
    },
    transform: jsonSchemaTransform,
  });
  if (config.docsEnabled) await app.register(swaggerUi, { routePrefix: '/docs', uiConfig: { docExpansion: 'list', deepLinking: false } });
}, { name: 'swagger' });
