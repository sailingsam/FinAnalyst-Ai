import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class TracingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('TracingInterceptor');

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();
    const traceId = uuidv4();
    const startTime = Date.now();

    request.traceId = traceId;

    const { method, url } = request;
    const userId = request.user?.id || 'anonymous';

    this.logger.log(
      `[${traceId}] ${method} ${url} - User: ${userId} - Start`,
    );

    return next.handle().pipe(
      tap({
        next: () => {
          const duration = Date.now() - startTime;
          this.logger.log(
            `[${traceId}] ${method} ${url} - User: ${userId} - ${duration}ms - Success`,
          );
        },
        error: (error) => {
          const duration = Date.now() - startTime;
          this.logger.error(
            `[${traceId}] ${method} ${url} - User: ${userId} - ${duration}ms - Error: ${error.message}`,
          );
        },
      }),
    );
  }
}
