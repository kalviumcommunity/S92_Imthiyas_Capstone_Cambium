import 'reflect-metadata';
import * as fs from 'fs';
import * as path from 'path';
import { DataSource } from 'typeorm';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

// Ensure OpenAPI generation never attempts live DB/Redis connections
process.env.NODE_ENV = 'test';
process.env.SKIP_STARTUP_MIGRATIONS = 'true';
process.env.JWT_SECRET =
  process.env.JWT_SECRET || 'cambium-openapi-export-secret-placeholder-32c';
process.env.REDIS_URL = '';

DataSource.prototype.initialize = async function initializeStub() {
  Object.defineProperty(this, 'isInitialized', {
    value: true,
    configurable: true,
    writable: true,
  });
  return this;
};

DataSource.prototype.destroy = async function destroyStub() {
  return;
};

async function exportOpenApi() {
  const { AppModule } = await import('../src/app.module');
  const app = await NestFactory.create(AppModule, { logger: ['error'] });

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Cambium API — Research Opportunity Discovery & Intelligence Platform')
    .setDescription(
      'Enterprise REST, SSE, and Distributed WebSockets API with Zero-Trust Auth, Outbox Consistency, and SRE Observability.',
    )
    .setVersion('2.0')
    .addBearerAuth()
    .addCookieAuth('cambium_refresh_token')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  const outDir = path.resolve(process.cwd(), '..', 'docs', 'api');
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, 'openapi.json');
  fs.writeFileSync(outFile, `${JSON.stringify(document, null, 2)}\n`, 'utf8');

  const pathCount = Object.keys(document.paths ?? {}).length;
  console.log(`Exported OpenAPI 3.0 specification (${pathCount} paths) to ${outFile}`);
  await app.close();
  process.exit(0);
}

exportOpenApi().catch((err) => {
  console.error('Failed to export OpenAPI specification:', err);
  process.exit(1);
});
