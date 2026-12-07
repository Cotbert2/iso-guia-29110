import { NestFactory } from '@nestjs/core';
import { SeedersModule, SeedersService } from '../seeders/seeders.module';

async function seed() {
  const app = await NestFactory.createApplicationContext(SeedersModule, {
    logger: false,
  });
  try {
    await app.get(SeedersService).run(process.env);
  } finally {
    await app.close();
  }
}

seed().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'La carga inicial falló.',
  );
  process.exitCode = 1;
});
