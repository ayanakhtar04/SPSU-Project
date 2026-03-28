import { Request, Response, NextFunction } from 'express';

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({ ok: false, error: 'Not found' });
}

export function errorHandler(err: any, _req: Request, res: Response, _next: NextFunction) {
  console.error('Unhandled error', err);
  const status = err.status || 500;
  res.status(status).json({ ok: false, error: err.message || 'Internal error' });
}
