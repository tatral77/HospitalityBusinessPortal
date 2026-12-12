import { INestApplication } from '@nestjs/common';
import { api, login, USERS } from './helpers';

export interface Fixtures {
  stores: Record<string, any>;
  weeks: any[];
  week: (weekNo: number) => any;
  dayIn: (weekNo: number, offsetDays?: number) => string;
  natures: { paidOut: Record<string, any>; paidIn: Record<string, any> };
}

/** Reference data looked up through the API (store #7916, week list, natures). */
export async function loadFixtures(app: INestApplication): Promise<Fixtures> {
  const owner = api(app, await login(app, USERS.owner));
  const [stores, weeks, natures] = await Promise.all([
    owner.get('/master/stores').expect(200),
    owner.get('/master/weeks?year=2026').expect(200),
    owner.get('/master/natures').expect(200),
  ]);
  const byNo: Record<string, any> = {};
  for (const s of stores.body) byNo[s.storeNo] = s;
  const byCode = (list: any[]) => Object.fromEntries(list.map((n) => [n.code, n]));
  const week = (weekNo: number) => weeks.body.find((w: any) => w.weekNo === weekNo);
  return {
    stores: byNo,
    weeks: weeks.body,
    week,
    dayIn: (weekNo, offsetDays = 1) =>
      new Date(new Date(week(weekNo).startsAt).getTime() + offsetDays * 86400000).toISOString().slice(0, 10),
    natures: { paidOut: byCode(natures.body.paidOutNatures), paidIn: byCode(natures.body.paidInNatures) },
  };
}
