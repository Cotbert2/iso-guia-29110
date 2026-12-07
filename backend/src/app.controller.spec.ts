import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { Database } from './infrastructure/database/database.module';

describe('AppController', () => {
  let appController: AppController;
  const database = { query: jest.fn() };

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService, { provide: Database, useValue: database }],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  it('checks database readiness for the deployment health probe', async () => {
    database.query.mockResolvedValue([{ ready: 1 }]);
    await expect(appController.health()).resolves.toEqual({ status: 'ok' });
    expect(database.query).toHaveBeenCalledWith('SELECT 1 AS ready');
  });

  it('reports an unavailable database to the deployment health probe', async () => {
    database.query.mockRejectedValue(new Error('database unavailable'));
    await expect(appController.health()).rejects.toMatchObject({ status: 503 });
  });

  describe('root', () => {
    it('should return "Hello World!"', () => {
      expect(appController.getHello()).toBe('Hello World!');
    });
  });
});
