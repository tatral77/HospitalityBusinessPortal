import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';

export const PASSWORD = 'Dennys2026!';

export const USERS = {
  owner: 'owner@lonestarhospitality.com',
  dirops: 'dirops@lonestarhospitality.com',
  accountant: 'accountant@lonestarhospitality.com',
  gm: 'gm.brenham@lonestarhospitality.com',
  shift: 'shift.brenham@lonestarhospitality.com',
};

export async function createApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication({ logger: ['error'] });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ transform: false }));
  await app.init();
  return app;
}

const tokens = new Map<string, string>();

export async function login(app: INestApplication, email: string): Promise<string> {
  if (tokens.has(email)) return tokens.get(email)!;
  const res = await request(app.getHttpServer())
    .post('/api/auth/login')
    .send({ email, password: PASSWORD, mfaCode: '123456' })
    .expect(201);
  tokens.set(email, res.body.accessToken);
  return res.body.accessToken;
}

export function api(app: INestApplication, token: string) {
  const server = app.getHttpServer();
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  return {
    get: (url: string) => auth(request(server).get(`/api${url}`)),
    post: (url: string, body?: any) => auth(request(server).post(`/api${url}`)).send(body ?? {}),
    patch: (url: string, body?: any) => auth(request(server).patch(`/api${url}`)).send(body ?? {}),
    put: (url: string, body?: any) => auth(request(server).put(`/api${url}`)).send(body ?? {}),
    delete: (url: string) => auth(request(server).delete(`/api${url}`)),
    upload: (url: string) => auth(request(server).post(`/api${url}`)),
  };
}

export function clearTokenCache() {
  tokens.clear();
}
