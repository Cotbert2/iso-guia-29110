import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { QueryFailedError } from 'typeorm';

@Catch(QueryFailedError)
export class QueryErrorFilter implements ExceptionFilter<QueryFailedError> {
  private readonly logger = new Logger(QueryErrorFilter.name);

  catch(error: QueryFailedError, host: ArgumentsHost) {
    const { code } = error.driverError as { code?: string };
    const response = host.switchToHttp().getResponse<Response>();
    if (code === '23505') {
      response
        .status(HttpStatus.CONFLICT)
        .json({ message: 'Ya existe un registro con esos datos.' });
      return;
    }
    if (code === '23503' || code === '23514' || code === '22P02') {
      response
        .status(HttpStatus.BAD_REQUEST)
        .json({
          message: 'Los datos no cumplen las restricciones del registro.',
        });
      return;
    }
    if (code === '40001' || code === '40P01') {
      response
        .status(HttpStatus.CONFLICT)
        .json({
          message: 'El registro cambió. Recarga y vuelve a intentarlo.',
        });
      return;
    }
    this.logger.error(
      `PostgreSQL operation failed (${code ?? 'unknown code'})`,
    );
    response
      .status(HttpStatus.INTERNAL_SERVER_ERROR)
      .json({ message: 'No se pudo guardar o consultar el registro.' });
  }
}
