import {
  ApprovalDecision,
  ApprovalLevel,
  ExpenseStatus,
  PrismaClient,
  RecapStatus,
  Role,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { ensureDatabaseUrl } from '../src/prisma/prisma.service';
import { seedPlatform } from './seed-platform';

ensureDatabaseUrl();
const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Denny\'s Multi-Store Operations Platform (SRS v1.1)...');

  // 1. Entities (Section 2.1)
  const entitiesData = [
    {
      legalName: 'HRSA LLC',
      state: 'TX',
      adpCompanyCode: '0N3',
      einLast4: '4821',
      bankAccounts: 'Brenham National Bank (...4401), Amex Corporate (...1009)',
      status: 'ACTIVE',
    },
    {
      legalName: 'CAH Investments Inc',
      state: 'TX',
      adpCompanyCode: '0N4',
      einLast4: '7390',
      bankAccounts: 'Simmons Bank (...8823), Amex Corporate (...2044)',
      status: 'ACTIVE',
    },
    {
      legalName: 'Buckwise LLC',
      state: 'TX',
      adpCompanyCode: 'JW1',
      einLast4: '1924',
      bankAccounts: 'Stellar Bank (...3310), PNC Bank (...9012)',
      status: 'ACTIVE',
    },
    {
      legalName: 'Buckwise Tulsa LLC',
      state: 'OK',
      adpCompanyCode: 'R4Z',
      einLast4: '5582',
      bankAccounts: 'Simmons Bank OK (...6104)',
      status: 'ACTIVE',
    },
    {
      legalName: 'HNMM Investments LLC',
      state: 'LA',
      adpCompanyCode: 'RLU',
      einLast4: '8417',
      bankAccounts: 'PNC Bank LA (...7741)',
      status: 'ACTIVE',
    },
  ];

  const entityMap: Record<string, any> = {};
  for (const e of entitiesData) {
    const upserted = await prisma.entity.upsert({
      where: { legalName: e.legalName },
      update: e,
      create: e,
    });
    entityMap[e.legalName] = upserted;
    entityMap[e.adpCompanyCode] = upserted;
  }

  // 2. Stores (Section 2.1 & FR-1.26)
  const storesData = [
    {
      storeNo: '7916',
      dennysRestaurantNo: '247916',
      name: "Denny's #7916 - Brenham",
      city: 'Brenham',
      state: 'TX',
      address: '2950 Hwy 36 S, Brenham, TX 77833',
      phone: '979-836-4800',
      email: 'store7916@lonestarhospitality.com',
      hiringEmail: 'Dennysbrenham@att.net',
      gmName: 'Carlos Mendez',
      secondaryContact: '936-510-0146 (ezCater / Shift Desk)',
      entityId: entityMap['HRSA LLC'].id,
      openedOn: new Date('2018-04-15'),
      targetLaborPct: 28.0,
      targetFoodPct: 27.0,
      notes: 'Owned real estate; kitchen remodel; 2024 equipment/spoilage claim',
      status: 'ACTIVE',
    },
    {
      storeNo: '8615',
      dennysRestaurantNo: '248615',
      name: "Denny's #8615 - Brookshire",
      city: 'Brookshire',
      state: 'TX',
      address: '709 Bains St (Pilot/Flying J), Brookshire, TX 77423',
      phone: '281-375-5200',
      email: 'store8615@lonestarhospitality.com',
      hiringEmail: 'careers8615@lonestarhospitality.com',
      gmName: 'Carlos Mendez',
      secondaryContact: '281-375-5201 (Travel Center Desk)',
      entityId: entityMap['CAH Investments Inc'].id,
      openedOn: new Date('2019-08-01'),
      targetLaborPct: 28.5,
      targetFoodPct: 27.0,
      notes: 'Inside Pilot/Flying J; percentage rent billed on DFO invoice',
      status: 'ACTIVE',
    },
    {
      storeNo: '7631',
      dennysRestaurantNo: '247631',
      name: "Denny's #7631 - College Station",
      city: 'College Station',
      state: 'TX',
      address: '1703 Texas Ave S, College Station, TX 77840',
      phone: '979-693-5520',
      email: 'store7631@lonestarhospitality.com',
      hiringEmail: 'Dennys7631@gmail.com',
      gmName: 'Angela Brooks',
      secondaryContact: '979-693-5521 (BOH Office)',
      entityId: entityMap['Buckwise LLC'].id,
      openedOn: new Date('2021-11-10'),
      targetLaborPct: 27.5,
      targetFoodPct: 26.5,
      notes: 'Acquired from prior franchisee; remodel due 12/31/2028',
      status: 'ACTIVE',
    },
    {
      storeNo: '8594',
      dennysRestaurantNo: '248594',
      name: "Denny's #8594 - Tulsa",
      city: 'Tulsa',
      state: 'OK',
      address: '2024 N 161st E Ave (Pilot/Flying J), Tulsa, OK 74116',
      phone: '918-438-1190',
      email: 'store8594@lonestarhospitality.com',
      hiringEmail: 'careers8594@lonestarhospitality.com',
      gmName: 'Marcus Vance',
      secondaryContact: '918-438-1192 (MUM Support)',
      entityId: entityMap['Buckwise Tulsa LLC'].id,
      openedOn: new Date('2026-10-01'),
      targetLaborPct: 29.0,
      targetFoodPct: 27.5,
      notes: 'Pilot/Flying J travel center; payroll started Oct 2026 (OK-W-4)',
      status: 'ACTIVE',
    },
    {
      storeNo: '9318',
      dennysRestaurantNo: '249318',
      name: "Denny's #9318 - Lake Charles",
      city: 'Lake Charles',
      state: 'LA',
      address: '3704 Hwy 27 S, Sulphur / Lake Charles, LA 70665',
      phone: '337-583-4010',
      email: 'store9318@lonestarhospitality.com',
      hiringEmail: 'careers9318@lonestarhospitality.com',
      gmName: 'Renee Thibodeaux',
      secondaryContact: '337-583-4012 (Shift Lead)',
      entityId: entityMap['HNMM Investments LLC'].id,
      openedOn: new Date('2026-03-15'),
      targetLaborPct: 27.5,
      targetFoodPct: 26.5,
      notes: 'Acquired Mar 2026; best Google rating in portfolio (Louisiana L-4)',
      status: 'ACTIVE',
    },
  ];

  const storeMap: Record<string, any> = {};
  for (const s of storesData) {
    const upserted = await prisma.store.upsert({
      where: { storeNo: s.storeNo },
      update: s,
      create: s,
    });
    storeMap[s.storeNo] = upserted;
  }

  // 3. Paid-Out Natures (FR-1.08: 12 seeded natures)
  const paidOutNaturesData = [
    { name: 'Food Paid out', code: 'FOOD_PAID_OUT', affectsFoodCost: true, affectsLabor: false, requiresEmp: false, sortOrder: 1 },
    { name: 'Non-Food', code: 'NON_FOOD', affectsFoodCost: false, affectsLabor: false, requiresEmp: false, sortOrder: 2 },
    { name: 'Advance Pay', code: 'ADVANCE_PAY', affectsFoodCost: false, affectsLabor: false, requiresEmp: true, sortOrder: 3 },
    { name: 'Cash back to Customer', code: 'CASH_BACK_CUSTOMER', affectsFoodCost: false, affectsLabor: false, requiresEmp: false, sortOrder: 4 },
    { name: 'Bonus', code: 'BONUS', affectsFoodCost: false, affectsLabor: true, requiresEmp: false, sortOrder: 5 },
    { name: 'Maintenance', code: 'MAINTENANCE', affectsFoodCost: false, affectsLabor: false, requiresEmp: false, sortOrder: 6 },
    { name: 'Pay Difference', code: 'PAY_DIFFERENCE', affectsFoodCost: false, affectsLabor: true, requiresEmp: false, sortOrder: 7 },
    { name: 'Cash Paid Labor', code: 'CASH_PAID_LABOR', affectsFoodCost: false, affectsLabor: true, requiresEmp: false, sortOrder: 8 },
    { name: 'Landscaping', code: 'LANDSCAPING', affectsFoodCost: false, affectsLabor: false, requiresEmp: false, sortOrder: 9 },
    { name: 'Office Supply', code: 'OFFICE_SUPPLY', affectsFoodCost: false, affectsLabor: false, requiresEmp: false, sortOrder: 10 },
    { name: 'Employee Effort Tip', code: 'EMPLOYEE_EFFORT_TIP', affectsFoodCost: false, affectsLabor: false, requiresEmp: false, sortOrder: 11 },
    { name: 'Other', code: 'OTHER', affectsFoodCost: false, affectsLabor: false, requiresEmp: false, sortOrder: 12 },
  ];

  const poNatureMap: Record<string, any> = {};
  for (const n of paidOutNaturesData) {
    const upserted = await prisma.paidOutNature.upsert({
      where: { code: n.code },
      update: n,
      create: n,
    });
    poNatureMap[n.code] = upserted;
  }

  // 4. Paid-In Natures (FR-1.09)
  const paidInNaturesData = [
    { name: 'Mclane Paid In', code: 'MCLANE_PAID_IN', affectsFoodCost: true, sortOrder: 1 },
    { name: 'Other Paid In', code: 'OTHER_PAID_IN', affectsFoodCost: false, sortOrder: 2 },
    { name: 'Other', code: 'OTHER', affectsFoodCost: false, sortOrder: 3 },
  ];

  const piNatureMap: Record<string, any> = {};
  for (const n of paidInNaturesData) {
    const upserted = await prisma.paidInNature.upsert({
      where: { code: n.code },
      update: n,
      create: n,
    });
    piNatureMap[n.code] = upserted;
  }

  // 5. Denny's Calendar for 2026 (FR-1.04: Week runs Thursday 7:00 AM to next Thursday
  // 7:00 AM; Jan 1, 2026 is a Thursday, so Week 1 starts there and ends 01/08/2026).
  const week1End = new Date('2026-01-08T07:00:00.000-06:00');
  const week1Start = new Date(week1End.getTime() - 7 * 24 * 60 * 60 * 1000);
  const weekMap: Record<number, any> = {};

  for (let w = 1; w <= 52; w++) {
    const startsAt = new Date(week1Start.getTime() + (w - 1) * 7 * 24 * 60 * 60 * 1000);
    const endsAt = new Date(startsAt.getTime() + 7 * 24 * 60 * 60 * 1000);
    const periodNo = Math.min(13, Math.ceil(w / 4));
    const midPoint = new Date(startsAt.getTime() + 3.5 * 24 * 60 * 60 * 1000);
    const month = midPoint.getUTCMonth() + 1;
    const toMMDDYYYY = (d: Date) =>
      `${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}-${d.getUTCFullYear()}`;
    const startStr = toMMDDYYYY(startsAt);
    const endStr = toMMDDYYYY(endsAt);
    const label = `W${String(w).padStart(2, '0')} (${startStr} 07:00 to ${endStr} 07:00)`;

    const upserted = await prisma.dennysWeek.upsert({
      where: { year_weekNo: { year: 2026, weekNo: w } },
      update: { startsAt, endsAt, periodNo, month, label },
      create: { year: 2026, weekNo: w, startsAt, endsAt, periodNo, month, label },
    });
    weekMap[w] = upserted;
  }

  // 6. Users & Store Role Assignments (Section 5.1, FR-1.02, FR-1.03)
  const passwordHash = await bcrypt.hash('Dennys2026!', 10);

  const usersData = [
    {
      email: 'owner@lonestarhospitality.com',
      name: 'Shahzad Masood',
      title: 'Managing Member / Owner',
      primaryRole: Role.OWNER,
      mfaEnabled: true,
    },
    {
      email: 'dirops@lonestarhospitality.com',
      name: 'Tariq Mahmood',
      title: 'Director of Operations',
      primaryRole: Role.DIR_OPS,
      mfaEnabled: true,
    },
    {
      email: 'accountant@lonestarhospitality.com',
      name: 'Elena Rostova, CPA',
      title: 'Franchise Group Accountant',
      primaryRole: Role.ACCOUNTANT,
      mfaEnabled: true,
    },
    {
      email: 'gm.brenham@lonestarhospitality.com',
      name: 'Carlos Mendez',
      title: 'Dual-Store General Manager (#7916 & #8615)',
      primaryRole: Role.GM,
      mfaEnabled: false,
    },
    {
      email: 'gm.collegestation@lonestarhospitality.com',
      name: 'Angela Brooks',
      title: 'General Manager (#7631) & MUM (#8594)',
      primaryRole: Role.GM,
      mfaEnabled: false,
    },
    {
      email: 'gm.tulsa@lonestarhospitality.com',
      name: 'Marcus Vance',
      title: 'General Manager (#8594 Tulsa)',
      primaryRole: Role.GM,
      mfaEnabled: false,
    },
    {
      email: 'gm.lakecharles@lonestarhospitality.com',
      name: 'Renee Thibodeaux',
      title: 'General Manager (#9318 Lake Charles)',
      primaryRole: Role.GM,
      mfaEnabled: false,
    },
    {
      email: 'shift.brenham@lonestarhospitality.com',
      name: 'David Morales',
      title: 'Shift Manager (#7916 Brenham)',
      primaryRole: Role.SHIFT_MGR,
      mfaEnabled: false,
    },
  ];

  const userMap: Record<string, any> = {};
  for (const u of usersData) {
    const upserted = await prisma.user.upsert({
      where: { email: u.email },
      update: {
        name: u.name,
        title: u.title,
        primaryRole: u.primaryRole,
        mfaEnabled: u.mfaEnabled,
      },
      create: {
        ...u,
        passwordHash,
        status: 'ACTIVE',
      },
    });
    userMap[u.email] = upserted;
  }

  // Assign stores (FR-1.02: Carlos covers #7916 and #8615; Angela is GM on #7631 and MUM on #8594)
  const roleAssignments = [
    {
      userId: userMap['gm.brenham@lonestarhospitality.com'].id,
      storeId: storeMap['7916'].id,
      role: Role.GM,
      isHomeStore: true,
    },
    {
      userId: userMap['gm.brenham@lonestarhospitality.com'].id,
      storeId: storeMap['8615'].id,
      role: Role.GM,
      isHomeStore: false,
    },
    {
      userId: userMap['gm.collegestation@lonestarhospitality.com'].id,
      storeId: storeMap['7631'].id,
      role: Role.GM,
      isHomeStore: true,
    },
    {
      userId: userMap['gm.collegestation@lonestarhospitality.com'].id,
      storeId: storeMap['8594'].id,
      role: Role.MUM,
      isHomeStore: false,
      startOn: new Date('2026-10-01'),
      endOn: new Date('2026-12-31'),
    },
    {
      userId: userMap['gm.tulsa@lonestarhospitality.com'].id,
      storeId: storeMap['8594'].id,
      role: Role.GM,
      isHomeStore: true,
    },
    {
      userId: userMap['gm.lakecharles@lonestarhospitality.com'].id,
      storeId: storeMap['9318'].id,
      role: Role.GM,
      isHomeStore: true,
    },
    {
      userId: userMap['shift.brenham@lonestarhospitality.com'].id,
      storeId: storeMap['7916'].id,
      role: Role.SHIFT_MGR,
      isHomeStore: true,
    },
  ];

  for (const ra of roleAssignments) {
    await prisma.userStoreRole.upsert({
      where: {
        userId_storeId_role: {
          userId: ra.userId,
          storeId: ra.storeId,
          role: ra.role,
        },
      },
      update: ra,
      create: ra,
    });
  }

  // 7. Seed Weekly Recaps for Week 44 (recent closed/reviewed week) & Week 45 (current active week, Nov 2026)
  const targetWeek45 = weekMap[45];
  const targetWeek44 = weekMap[44];

  const week45Samples = [
    {
      storeNo: '7916',
      netSale: 34820.5,
      laborSystem: 8940.25,
      mclaneTotal: 9640.0,
      mclaneFood: 8420.0,
      produce: 885.4,
      status: RecapStatus.SUBMITTED,
      submittedById: userMap['gm.brenham@lonestarhospitality.com'].id,
    },
    {
      storeNo: '8615',
      netSale: 28132.49,
      laborSystem: 8120.0,
      mclaneTotal: 8410.0,
      mclaneFood: 7590.0,
      produce: 740.0,
      status: RecapStatus.REVIEWED,
      submittedById: userMap['gm.brenham@lonestarhospitality.com'].id,
      reviewedById: userMap['dirops@lonestarhospitality.com'].id,
    },
    {
      storeNo: '7631',
      netSale: 41250.0,
      laborSystem: 10980.0,
      mclaneTotal: 11200.0,
      mclaneFood: 9850.0,
      produce: 1020.0,
      status: RecapStatus.LOCKED,
      submittedById: userMap['gm.collegestation@lonestarhospitality.com'].id,
      reviewedById: userMap['dirops@lonestarhospitality.com'].id,
      lockedById: userMap['dirops@lonestarhospitality.com'].id,
    },
    {
      storeNo: '8594',
      netSale: 29400.0,
      laborSystem: 8890.0,
      mclaneTotal: 8950.0,
      mclaneFood: 7980.0,
      produce: 690.0,
      status: RecapStatus.DRAFT,
    },
    {
      storeNo: '9318',
      netSale: 38910.0,
      laborSystem: 10120.0,
      mclaneTotal: 10450.0,
      mclaneFood: 9240.0,
      produce: 910.0,
      status: RecapStatus.SUBMITTED,
      submittedById: userMap['gm.lakecharles@lonestarhospitality.com'].id,
    },
  ];

  for (const s of week45Samples) {
    const store = storeMap[s.storeNo];
    const recap = await prisma.weeklyRecap.upsert({
      where: {
        storeId_weekId: {
          storeId: store.id,
          weekId: targetWeek45.id,
        },
      },
      update: {
        netSale: s.netSale,
        laborSystem: s.laborSystem,
        mclaneTotal: s.mclaneTotal,
        mclaneFood: s.mclaneFood,
        produce: s.produce,
        status: s.status,
        submittedById: s.submittedById || null,
        submittedAt: s.submittedById ? new Date() : null,
        reviewedById: s.reviewedById || null,
        reviewedAt: s.reviewedById ? new Date() : null,
        lockedById: s.lockedById || null,
        lockedAt: s.lockedById ? new Date() : null,
      },
      create: {
        storeId: store.id,
        weekId: targetWeek45.id,
        netSale: s.netSale,
        laborSystem: s.laborSystem,
        mclaneTotal: s.mclaneTotal,
        mclaneFood: s.mclaneFood,
        produce: s.produce,
        status: s.status,
        submittedById: s.submittedById || null,
        submittedAt: s.submittedById ? new Date() : null,
        reviewedById: s.reviewedById || null,
        reviewedAt: s.reviewedById ? new Date() : null,
        lockedById: s.lockedById || null,
        lockedAt: s.lockedById ? new Date() : null,
      },
    });

    // Clear and re-seed sample Paid Outs, Paid Ins, and Cash Deposits for Store #7916 on Week 45
    if (s.storeNo === '7916') {
      await prisma.paidOut.deleteMany({ where: { recapId: recap.id } });
      await prisma.paidIn.deleteMany({ where: { recapId: recap.id } });
      await prisma.cashDeposit.deleteMany({ where: { recapId: recap.id } });

      const baseDate = new Date(targetWeek45.startsAt.getTime() + 24 * 60 * 60 * 1000);

      await prisma.paidOut.createMany({
        data: [
          {
            storeId: store.id,
            weekId: targetWeek45.id,
            recapId: recap.id,
            date: baseDate,
            amount: 64.5,
            natureId: poNatureMap['FOOD_PAID_OUT'].id,
            description: 'Emergency eggs and heavy cream from HEB Brenham',
            receiptFileName: 'heb_receipt_7916.jpg',
            approvalRequiredLevel: ApprovalLevel.GM,
            approvalStatus: ApprovalDecision.APPROVED,
            approvedById: userMap['gm.brenham@lonestarhospitality.com'].id,
            approvedAt: new Date(),
            approvalComment: 'Approved within GM $100 limit',
            createdById: userMap['gm.brenham@lonestarhospitality.com'].id,
          },
          {
            storeId: store.id,
            weekId: targetWeek45.id,
            recapId: recap.id,
            date: new Date(baseDate.getTime() + 24 * 60 * 60 * 1000),
            amount: 160.0,
            natureId: poNatureMap['CASH_PAID_LABOR'].id,
            description: 'Weekend dish pit coverage (12 hrs)',
            employeeName: 'Jorge Ramirez',
            approvalRequiredLevel: ApprovalLevel.DIR_OPS,
            approvalStatus: ApprovalDecision.APPROVED,
            approvedById: userMap['dirops@lonestarhospitality.com'].id,
            approvedAt: new Date(),
            approvalComment: 'Approved by Director of Operations',
            createdById: userMap['gm.brenham@lonestarhospitality.com'].id,
          },
          {
            storeId: store.id,
            weekId: targetWeek45.id,
            recapId: recap.id,
            date: new Date(baseDate.getTime() + 2 * 24 * 60 * 60 * 1000),
            amount: 250.0,
            natureId: poNatureMap['ADVANCE_PAY'].id,
            description: 'Cash advance repaid over next 3 pay dates',
            employeeName: 'Maria Gonzalez (Server)',
            approvalRequiredLevel: ApprovalLevel.DIR_OPS,
            approvalStatus: ApprovalDecision.PENDING,
            createdById: userMap['gm.brenham@lonestarhospitality.com'].id,
          },
          {
            storeId: store.id,
            weekId: targetWeek45.id,
            recapId: recap.id,
            date: new Date(baseDate.getTime() + 3 * 24 * 60 * 60 * 1000),
            amount: 85.0,
            natureId: poNatureMap['LANDSCAPING'].id,
            description: 'Bi-weekly lawn mowing and edging around Hwy 36 frontage',
            approvalRequiredLevel: ApprovalLevel.GM,
            approvalStatus: ApprovalDecision.APPROVED,
            approvedById: userMap['gm.brenham@lonestarhospitality.com'].id,
            approvedAt: new Date(),
            createdById: userMap['gm.brenham@lonestarhospitality.com'].id,
          },
        ],
      });

      await prisma.paidIn.create({
        data: {
          storeId: store.id,
          weekId: targetWeek45.id,
          recapId: recap.id,
          date: new Date(baseDate.getTime() + 24 * 60 * 60 * 1000),
          amount: 112.4,
          natureId: piNatureMap['MCLANE_PAID_IN'].id,
          description: 'McLane credit memo #CM-608912 for damaged syrup case',
          notes: 'DC 608 Lewisville route credit',
          createdById: userMap['gm.brenham@lonestarhospitality.com'].id,
        },
      });

      await prisma.cashDeposit.createMany({
        data: [
          {
            storeId: store.id,
            weekId: targetWeek45.id,
            recapId: recap.id,
            date: baseDate,
            depositDue: 1420.0,
            depositMade: 1420.0,
            overShort: 0,
            comment: 'Balanced with DSR',
            createdById: userMap['gm.brenham@lonestarhospitality.com'].id,
          },
          {
            storeId: store.id,
            weekId: targetWeek45.id,
            recapId: recap.id,
            date: new Date(baseDate.getTime() + 24 * 60 * 60 * 1000),
            depositDue: 1685.5,
            depositMade: 1608.7,
            overShort: -76.8,
            comment: 'Register 2 drawer count variance under investigation with night shift',
            createdById: userMap['gm.brenham@lonestarhospitality.com'].id,
          },
        ],
      });
    }
  }

  // Also seed Week 44 for #7916 so 52-week summary has multiple weeks
  await prisma.weeklyRecap.upsert({
    where: {
      storeId_weekId: {
        storeId: storeMap['7916'].id,
        weekId: targetWeek44.id,
      },
    },
    update: {},
    create: {
      storeId: storeMap['7916'].id,
      weekId: targetWeek44.id,
      netSale: 33410.0,
      laborSystem: 8650.0,
      mclaneTotal: 9120.0,
      mclaneFood: 8050.0,
      produce: 815.0,
      status: RecapStatus.LOCKED,
      submittedById: userMap['gm.brenham@lonestarhospitality.com'].id,
      submittedAt: new Date(),
      reviewedById: userMap['dirops@lonestarhospitality.com'].id,
      reviewedAt: new Date(),
      lockedById: userMap['dirops@lonestarhospitality.com'].id,
      lockedAt: new Date(),
    },
  });

  // 8. Seed Expense Requests (FR-1.23 & FR-1.24)
  const existingExpenses = await prisma.expenseRequest.count();
  if (existingExpenses === 0) {
    await prisma.expenseRequest.createMany({
      data: [
        {
          storeId: storeMap['7916'].id,
          requesterId: userMap['gm.brenham@lonestarhospitality.com'].id,
          vendor: 'Hobart Service Texas',
          category: 'Supplies and Maintenance',
          description: 'Emergency dishwasher booster heater valve replacement',
          amount: 645.0,
          invoiceNumber: 'INV-HOB-88219',
          receiptFileName: 'hobart_inv_88219.pdf',
          requiredLevel: ApprovalLevel.DIR_OPS,
          status: ExpenseStatus.SUBMITTED,
        },
        {
          storeId: storeMap['7631'].id,
          requesterId: userMap['dirops@lonestarhospitality.com'].id,
          vendor: 'Arctic Air Commercial',
          category: 'Equipment & Facilities',
          description: 'Walk-in freezer evaporator coil replacement (College Station)',
          amount: 1850.0,
          invoiceNumber: 'INV-ARC-4012',
          receiptFileName: 'arctic_air_4012.pdf',
          requiredLevel: ApprovalLevel.OWNER,
          status: ExpenseStatus.APPROVED,
          approvedById: userMap['owner@lonestarhospitality.com'].id,
          approvedAt: new Date(),
          approvalComment: 'Approved by Owner (exceeds $1,000 limit)',
        },
        {
          storeId: storeMap['8615'].id,
          requesterId: userMap['gm.brenham@lonestarhospitality.com'].id,
          vendor: 'Ecolab Pest & Sanitation',
          category: 'Supplies and Maintenance',
          description: 'Monthly dish machine sanitizer & degreaser restock',
          amount: 420.5,
          invoiceNumber: 'ECO-991042',
          requiredLevel: ApprovalLevel.DIR_OPS,
          status: ExpenseStatus.PAID,
          approvedById: userMap['dirops@lonestarhospitality.com'].id,
          approvedAt: new Date(),
          paidById: userMap['accountant@lonestarhospitality.com'].id,
          paidOn: new Date(),
          paymentMethod: 'ACH - Simmons Bank (...8823)',
          paymentRef: 'ACH-20261108-044',
        },
      ],
    });
  }

  // 9. Seed Staff Memos (FR-1.25)
  const existingMemos = await prisma.memo.count();
  if (existingMemos === 0) {
    const memo1 = await prisma.memo.create({
      data: {
        title: 'Mandatory Friday 10:00 AM Weekly Recap Cut-Off & Paid-Out Receipt Policy',
        body: `Effective immediately across all 5 stores (#7916, #8615, #7631, #8594, #9318):\n\n1. Every Denny's week closes Thursday at 7:00 AM Central. GMs must submit their Weekly Recap in the Restaurant Portal before Friday at 10:00 AM.\n2. Every Cash Paid Out must include a clear photo of the vendor receipt or signed advance voucher.\n3. Paid outs between $100.01 and $1,000.00 require Director of Operations approval before the week can be locked. Any paid out or expense above $1,000.00 requires Owner approval.`,
        priority: 'URGENT',
        targetAllStores: true,
        storeIds: [],
        signedByName: 'Tariq Mahmood',
        signedByTitle: 'Director of Operations',
        authorId: userMap['dirops@lonestarhospitality.com'].id,
      },
    });

    await prisma.memoAck.create({
      data: {
        memoId: memo1.id,
        userId: userMap['gm.brenham@lonestarhospitality.com'].id,
        storeId: storeMap['7916'].id,
        ackNote: 'Acknowledged and posted in BOH office at #7916 and #8615.',
      },
    });

    await prisma.memo.create({
      data: {
        title: 'Tulsa #8594 & Lake Charles #9318 Onboarding & State Tax Form Compliance',
        body: `Please ensure all new hires complete their state-specific withholding forms before being placed on the FOH/BOH schedule:\n- Store #8594 (Tulsa, OK): Oklahoma Form OK-W-4 is mandatory alongside Federal W-4.\n- Store #9318 (Lake Charles, LA): Louisiana Form L-4 is mandatory alongside Federal W-4.\n- I-9 Section 1 must be completed by Day 1 and Section 2 within 3 business days.`,
        priority: 'IMPORTANT',
        targetAllStores: false,
        storeIds: [storeMap['8594'].id, storeMap['9318'].id],
        signedByName: 'Tariq Mahmood',
        signedByTitle: 'Director of Operations',
        authorId: userMap['dirops@lonestarhospitality.com'].id,
      },
    });
  }

  // 10. Seed a Pending Signup Request (FR-1.21)
  const pendingEmail = 'new.shiftmgr@lonestarhospitality.com';
  const existingSignup = await prisma.signupRequest.findUnique({ where: { email: pendingEmail } });
  if (!existingSignup) {
    await prisma.signupRequest.create({
      data: {
        email: pendingEmail,
        name: 'Samantha Carter',
        passwordHash,
        requestedRole: Role.SHIFT_MGR,
        requestedStoreNo: '7631',
        notes: 'Newly promoted Shift Manager at College Station #7631 requesting portal access.',
        status: 'PENDING',
      },
    });
  }

  // ==========================================================================
  // 11. PHASE 2 SEEDING: McLane Order Guide, Produce, Invoices & Monthly Count
  // ==========================================================================
  const itemsData = [
    // Exact Acceptance Criterion 1 item: Biscuits CA-144EA
    {
      vendorItemNo: '104821',
      description: 'Buttermilk Biscuits Bake-in-Pan',
      vendorName: 'McLane',
      uom: 'CA-144EA',
      packQty: 144,
      homeArea: 'Freezer',
      category: 'FOOD',
      glCode: '5008 Bakery & Bread',
      buildToQty: 8,
      avgWeeklyUsage: 5.5,
      casePrice: 54.0,
      previousCasePrice: 51.5,
      changeFlag: 'PRICE_CHANGE',
      active: true,
    },
    // Exact Acceptance Criterion 2 item: Lemons (1 case at $49.55 + 2 dozen at $4.33 = $58.21)
    {
      vendorItemNo: 'PRO-LEM-01',
      description: 'Fresh Choice Lemons (165 ct Case / Dozen)',
      vendorName: 'Brothers Produce',
      uom: 'CASE',
      packQty: 14,
      homeArea: 'Produce',
      category: 'FOOD',
      glCode: '5015 Produce',
      buildToQty: 4,
      avgWeeklyUsage: 2.5,
      casePrice: 49.55,
      partialUnit: 'DZ',
      partialPrice: 4.33,
      changeFlag: 'UNCHANGED',
      active: true,
    },
    {
      vendorItemNo: '209114',
      description: 'Hickory Smoked Bacon Strips 14/18',
      vendorName: 'McLane',
      uom: 'CA-6EA',
      packQty: 6,
      homeArea: 'Cooler',
      category: 'FOOD',
      glCode: '5001 Meats & Poultry',
      buildToQty: 14,
      avgWeeklyUsage: 10.0,
      casePrice: 82.0,
      previousCasePrice: 79.0,
      changeFlag: 'PRICE_CHANGE',
      active: true,
    },
    {
      vendorItemNo: '310445',
      description: 'Liquid Whole Eggs Pasteurized Carton',
      vendorName: 'McLane',
      uom: 'CA-12EA',
      packQty: 12,
      homeArea: 'Cooler',
      category: 'FOOD',
      glCode: '5004 Dairy & Eggs',
      buildToQty: 18,
      avgWeeklyUsage: 14.0,
      casePrice: 68.5,
      changeFlag: 'UNCHANGED',
      active: true,
    },
    {
      vendorItemNo: '412890',
      description: 'New York Style Cheesecake Sliced',
      vendorName: 'McLane',
      uom: 'CA-4EA',
      packQty: 4,
      homeArea: 'Freezer',
      category: 'FOOD',
      glCode: '5012 Cakes and Desserts',
      buildToQty: 5,
      avgWeeklyUsage: 3.0,
      casePrice: 64.0,
      changeFlag: 'NEW_ITEM',
      active: true,
    },
    {
      vendorItemNo: '518220',
      description: 'Golden Buttermilk Pancake Mix (50 lb)',
      vendorName: 'McLane',
      uom: 'CA-6EA',
      packQty: 6,
      homeArea: 'Dry Storage',
      category: 'FOOD',
      glCode: '5008 Bakery & Bread',
      buildToQty: 10,
      avgWeeklyUsage: 7.0,
      casePrice: 46.0,
      changeFlag: 'UNCHANGED',
      active: true,
    },
    {
      vendorItemNo: 'PRO-TOM-02',
      description: 'Sliced Roma Tomatoes Bulk',
      vendorName: 'Brothers Produce',
      uom: 'CASE',
      packQty: 5,
      homeArea: 'Produce',
      category: 'FOOD',
      glCode: '5015 Produce',
      buildToQty: 6,
      avgWeeklyUsage: 4.5,
      casePrice: 32.0,
      partialUnit: 'LB-5',
      partialPrice: 6.8,
      changeFlag: 'UNCHANGED',
      active: true,
    },
    {
      vendorItemNo: '890112',
      description: '3-Compartment Hinged To-Go Clamshell (Burger Den / Denny\'s)',
      vendorName: 'McLane',
      uom: 'CA-200EA',
      packQty: 200,
      homeArea: 'Dry Storage',
      category: 'NON_FOOD',
      glCode: '6010 Paper & Disposables',
      buildToQty: 8,
      avgWeeklyUsage: 5.0,
      casePrice: 58.0,
      changeFlag: 'UNCHANGED',
      active: true,
    },
    {
      vendorItemNo: '991004',
      description: 'Seasonal Pumpkin Spice Creamer (Discontinued)',
      vendorName: 'McLane',
      uom: 'CA-6EA',
      packQty: 6,
      homeArea: 'Cooler',
      category: 'FOOD',
      glCode: '5004 Dairy & Eggs',
      buildToQty: 0,
      avgWeeklyUsage: 0,
      casePrice: 38.0,
      changeFlag: 'DROPPED',
      active: false,
    },
  ];

  const itemMap: Record<string, any> = {};
  for (const it of itemsData) {
    const upserted = await prisma.item.upsert({
      where: { vendorItemNo: it.vendorItemNo },
      update: it,
      create: it,
    });
    itemMap[it.vendorItemNo] = upserted;
  }

  // Seed Vendor Invoices & Credit Memos for Store #7916 (FR-2.05, FR-2.06, FR-2.07)
  const existingInvCount = await prisma.vendorInvoice.count({
    where: { storeId: storeMap['7916'].id },
  });
  if (existingInvCount === 0) {
    await prisma.vendorInvoice.createMany({
      data: [
        {
          storeId: storeMap['7916'].id,
          weekId: targetWeek45.id,
          vendorName: 'McLane Foodservice (DC 608 Lewisville)',
          invoiceNo: 'MCL-608-948210',
          poNumber: 'PO-7916-W45',
          date: new Date('2026-10-30T12:00:00Z'),
          type: 'INVOICE',
          total: 9640.0,
          foodAmount: 8420.0,
          nonFoodAmount: 1220.0,
          fileName: 'McLane_Inv_948210_Store7916.pdf',
          syncedToRecap: true,
        },
        {
          storeId: storeMap['7916'].id,
          weekId: targetWeek45.id,
          vendorName: 'McLane Foodservice (DC 608 Lewisville)',
          invoiceNo: 'CM-608912',
          poNumber: 'PO-7916-W45',
          date: new Date('2026-10-31T12:00:00Z'),
          type: 'CREDIT',
          reasonCode: 'Damaged',
          total: 112.4,
          foodAmount: 112.4,
          nonFoodAmount: 0,
          fileName: 'McLane_Credit_CM608912.pdf',
          syncedToRecap: true,
        },
        {
          storeId: storeMap['7916'].id,
          weekId: targetWeek45.id,
          vendorName: 'Brothers Produce',
          invoiceNo: 'BP-2026-44109',
          date: new Date('2026-11-01T12:00:00Z'),
          type: 'INVOICE',
          total: 885.4,
          foodAmount: 885.4,
          nonFoodAmount: 0,
          fileName: 'BrothersProduce_44109.pdf',
          syncedToRecap: true,
        },
      ],
    });
  }

  // Seed Monthly Inventory Counts for Store #7916:
  // Month 10 (October 2026): Locked with Closing Inventory = $20,000.00
  // Month 11 (November 2026): Carries Opening = $20,000.00, Net Food Purchases = $15,000.00,
  // Closing = $19,500.00, Monthly Sales = $55,000.00 -> Food Cost % = 28.18% (Acceptance Criteria 7.3)
  await prisma.inventoryCount.upsert({
    where: {
      storeId_year_month: {
        storeId: storeMap['7916'].id,
        year: 2026,
        month: 10,
      },
    },
    update: {
      openingValue: 19800.0,
      closingValue: 20000.0,
      netFoodPurchases: 14900.0,
      monthlySales: 53500.0,
      costOfFoodUsed: 14700.0,
      foodCostPct: 27.48,
      status: 'LOCKED',
      countedByFreezer: 'Carlos Mendez',
      countedByCooler: 'Carlos Mendez',
      countedByDry: 'David Morales',
      countedByProduce: 'David Morales',
    },
    create: {
      storeId: storeMap['7916'].id,
      year: 2026,
      month: 10,
      openingValue: 19800.0,
      closingValue: 20000.0,
      netFoodPurchases: 14900.0,
      monthlySales: 53500.0,
      costOfFoodUsed: 14700.0,
      foodCostPct: 27.48,
      status: 'LOCKED',
      countedByFreezer: 'Carlos Mendez',
      countedByCooler: 'Carlos Mendez',
      countedByDry: 'David Morales',
      countedByProduce: 'David Morales',
    },
  });

  const novCount = await prisma.inventoryCount.upsert({
    where: {
      storeId_year_month: {
        storeId: storeMap['7916'].id,
        year: 2026,
        month: 11,
      },
    },
    update: {},
    create: {
      storeId: storeMap['7916'].id,
      year: 2026,
      month: 11,
      openingValue: 20000.0,
      closingValue: 19500.0,
      netFoodPurchases: 15000.0,
      // Purchases are derived from posted invoices unless overridden; the acceptance
      // scenario (SRS 7.3) states $15,000 of net food purchases, so seed it as the override.
      netFoodPurchasesOverride: 15000.0,
      netFoodPurchasesOverrideReason: 'SRS 7.3 acceptance scenario: $15,000 net food purchases',
      monthlySales: 55000.0,
      costOfFoodUsed: 15500.0,
      foodCostPct: 28.18,
      status: 'DRAFT',
      countedByFreezer: 'Carlos Mendez',
      countedByCooler: 'Carlos Mendez',
      countedByDry: 'David Morales',
      countedByProduce: 'David Morales',
    },
  });

  // Seed the exact Acceptance Criteria 7.3 count lines on November 2026 count:
  // 1) Biscuits CA-144EA: 2 boxes in Freezer + 36 packets in Kitchen = 2.25 cases ($121.50)
  // 2) Lemons: 1 case at $49.55 + 2 dozen at $4.33 = $58.21
  // 3) Remaining Cooler/Dry lines totaling $19,500.00 closing food inventory
  const existingLines = await prisma.inventoryCountLine.count({
    where: { countId: novCount.id },
  });
  if (existingLines === 0) {
    await prisma.inventoryCountLine.createMany({
      data: [
        {
          countId: novCount.id,
          itemId: itemMap['104821'].id,
          location: 'Freezer',
          boxes: 2,
          packets: 0,
          totalCases: 2.0,
          value: 108.0,
        },
        {
          countId: novCount.id,
          itemId: itemMap['104821'].id,
          location: 'Kitchen',
          boxes: 0,
          packets: 36,
          totalCases: 0.25,
          value: 13.5,
        },
        {
          countId: novCount.id,
          itemId: itemMap['PRO-LEM-01'].id,
          location: 'Produce',
          boxes: 1,
          packets: 2,
          totalCases: 1.1429,
          value: 58.21,
        },
        {
          countId: novCount.id,
          itemId: itemMap['209114'].id,
          location: 'Cooler',
          boxes: 120,
          packets: 0,
          totalCases: 120.0,
          value: 9840.0,
        },
        {
          countId: novCount.id,
          itemId: itemMap['518220'].id,
          location: 'Dry Storage',
          boxes: 206,
          packets: 0,
          totalCases: 206.0,
          value: 9480.29, // Brings total food closing value to exactly $19,500.00!
        },
      ],
    });
  }

  // Seed Waste & Spoilage Log (FR-2.18)
  const existingWaste = await prisma.wasteLog.count({
    where: { storeId: storeMap['7916'].id },
  });
  if (existingWaste === 0) {
    await prisma.wasteLog.create({
      data: {
        storeId: storeMap['7916'].id,
        itemId: itemMap['310445'].id,
        date: new Date('2026-11-02T14:00:00Z'),
        qtyCases: 1.5,
        estimatedValue: 102.75,
        reason: 'Equipment Breakdown',
        photoFileName: 'cooler_spoilage_7916.jpg',
        notes: 'Reach-in line cooler gasket failure during Sunday morning rush',
        createdById: userMap['gm.brenham@lonestarhospitality.com'].id,
      },
    });
  }

  // ==========================================================================
  // 12. PHASE 3 SEEDING: Employees, Pay Periods, Tip-Credit Audit, EPI & HR
  // ==========================================================================
  const employeesData = [
    // Store #7916 Brenham, TX (HRSA LLC - 0N3)
    {
      name: 'Maria Gonzalez',
      storeNo: '7916',
      xformityEmpNo: '1041',
      corporateId: 'XF-7916-1041',
      adpFileNo: '001041',
      adpAssociateId: 'A-7916-01',
      workState: 'TX',
      status: 'ACTIVE',
      igniteCompletionPct: 100,
      jobs: [
        { jobCode: '5', jobDesc: 'Server', payRate: 2.13, tipped: true },
        { jobCode: '12', jobDesc: 'Host', payRate: 11.0, tipped: false }, // FR-3.07 multi-job
      ],
    },
    {
      name: 'Kayla Henderson',
      storeNo: '7916',
      xformityEmpNo: '1048',
      corporateId: 'XF-7916-1048',
      adpFileNo: '001048',
      adpAssociateId: 'A-7916-02',
      workState: 'TX',
      status: 'ACTIVE',
      igniteCompletionPct: 92,
      jobs: [{ jobCode: '5', jobDesc: 'Server', payRate: 2.13, tipped: true }],
    },
    {
      name: 'Roberto Sanchez',
      storeNo: '7916',
      xformityEmpNo: '1055',
      corporateId: 'XF-7916-1055',
      adpFileNo: '001055',
      adpAssociateId: 'A-7916-03',
      workState: 'TX',
      status: 'ACTIVE',
      igniteCompletionPct: 95,
      jobs: [{ jobCode: '4', jobDesc: 'Cook', payRate: 13.5, tipped: false }],
    },
    // Store #8615 Brookshire, TX (CAH Investments Inc - 0N4) — includes 1 unmapped employee to demonstrate FR-3.05 block!
    {
      name: 'Devon Brooks (Unmapped Corp ID)',
      storeNo: '8615',
      xformityEmpNo: '2019',
      corporateId: 'XF-8615-2019',
      adpFileNo: null, // Unmapped! Triggers FR-3.05 until mapped
      adpAssociateId: null,
      workState: 'TX',
      status: 'ACTIVE',
      igniteCompletionPct: 80,
      jobs: [{ jobCode: '5', jobDesc: 'Server', payRate: 2.13, tipped: true }],
    },
    // Store #7631 College Station, TX (Buckwise LLC - JW1)
    {
      name: 'brianna_miller_cs',
      displayName: 'Brianna Miller',
      storeNo: '7631',
      xformityEmpNo: '3011',
      corporateId: 'XF-7631-3011',
      adpFileNo: '003011',
      adpAssociateId: 'A-7631-01',
      workState: 'TX',
      status: 'ACTIVE',
      igniteCompletionPct: 100,
      jobs: [{ jobCode: '55', jobDesc: 'Diamond Shift Coord.', payRate: 15.0, tipped: false }],
    },
    // Store #8594 Tulsa, OK (Buckwise Tulsa LLC - R4Z) — Oklahoma OK-W-4 state rule (FR-3.12)
    {
      name: 'Caleb Thornton (Tulsa OK New Hire)',
      storeNo: '8594',
      xformityEmpNo: '4022',
      corporateId: 'XF-8594-4022',
      adpFileNo: '004022',
      adpAssociateId: 'A-8594-01',
      workState: 'OK',
      status: 'ONBOARDING',
      igniteCompletionPct: 60,
      jobs: [{ jobCode: '4', jobDesc: 'Cook', payRate: 13.5, tipped: false }],
    },
    // Store #9318 Lake Charles, LA (HNMM Investments LLC - RLU) — Louisiana L-4 state rule (FR-3.12)
    {
      name: 'Camille Boudreaux (Lake Charles LA)',
      storeNo: '9318',
      xformityEmpNo: '5010',
      corporateId: 'XF-9318-5010',
      adpFileNo: '005010',
      adpAssociateId: 'A-9318-01',
      workState: 'LA',
      status: 'ACTIVE',
      igniteCompletionPct: 100,
      jobs: [{ jobCode: '5', jobDesc: 'Server', payRate: 2.13, tipped: true }],
    },
  ];

  const empMap: Record<string, any> = {};
  for (const e of employeesData) {
    const store = storeMap[e.storeNo];
    const upserted = await prisma.employee.upsert({
      where: { corporateId: e.corporateId },
      update: {
        name: (e as any).displayName || e.name,
        storeId: store.id,
        xformityEmpNo: e.xformityEmpNo,
        adpFileNo: e.adpFileNo,
        adpAssociateId: e.adpAssociateId,
        workState: e.workState,
        status: e.status,
        igniteCompletionPct: e.igniteCompletionPct,
      },
      create: {
        name: (e as any).displayName || e.name,
        storeId: store.id,
        xformityEmpNo: e.xformityEmpNo,
        corporateId: e.corporateId,
        adpFileNo: e.adpFileNo,
        adpAssociateId: e.adpAssociateId,
        workState: e.workState,
        status: e.status,
        igniteCompletionPct: e.igniteCompletionPct,
      },
    });
    empMap[e.corporateId] = upserted;

    for (const j of e.jobs) {
      await prisma.employeeJob.upsert({
        where: {
          employeeId_jobCode: {
            employeeId: upserted.id,
            jobCode: j.jobCode,
          },
        },
        update: {
          storeId: store.id,
          jobDesc: j.jobDesc,
          payRate: j.payRate,
          tipped: j.tipped,
        },
        create: {
          employeeId: upserted.id,
          storeId: store.id,
          jobCode: j.jobCode,
          jobDesc: j.jobDesc,
          payRate: j.payRate,
          tipped: j.tipped,
        },
      });
    }

    // Seed Onboarding Tasks per employee (FR-3.12 & FR-3.14)
    const existingTasks = await prisma.onboardingTask.count({
      where: { employeeId: upserted.id },
    });
    if (existingTasks === 0) {
      const isCompleted = e.status === 'ACTIVE';
      const stateTitle =
        e.workState === 'OK'
          ? '3. Oklahoma Form OK-W-4 (Mandatory for Tulsa #8594)'
          : e.workState === 'LA'
            ? '3. Louisiana Form L-4 (Mandatory for Lake Charles #9318)'
            : '3. Texas State Withholding (No State Tax Form Required)';
      const i9Ret = new Date(Date.now() + 3 * 365 * 24 * 60 * 60 * 1000);

      await prisma.onboardingTask.createMany({
        data: [
          {
            employeeId: upserted.id,
            taskType: 'PERSONAL_INFO',
            title: '1. Personal Information & Emergency Contact Sheet',
            stateRule: 'ALL',
            isI9Vault: false,
            requiredBeforeSchedule: true,
            completed: true,
            completedOn: new Date(),
          },
          {
            employeeId: upserted.id,
            taskType: 'FED_W4',
            title: '2. Federal Form W-4',
            stateRule: 'ALL',
            isI9Vault: false,
            requiredBeforeSchedule: true,
            completed: true,
            completedOn: new Date(),
          },
          {
            employeeId: upserted.id,
            taskType: 'STATE_TAX_FORM',
            title: stateTitle,
            stateRule: e.workState,
            isI9Vault: false,
            requiredBeforeSchedule: true,
            completed: isCompleted,
            completedOn: isCompleted ? new Date() : null,
          },
          {
            employeeId: upserted.id,
            taskType: 'I9_SECTION_1',
            title: '4. Form I-9 Section 1 (By Day 1 — Restricted I-9 Vault)',
            stateRule: 'ALL',
            isI9Vault: true,
            retentionDate: i9Ret,
            requiredBeforeSchedule: true,
            completed: isCompleted,
            completedOn: isCompleted ? new Date() : null,
          },
          {
            employeeId: upserted.id,
            taskType: 'I9_SECTION_2',
            title: '5. Form I-9 Section 2 ID Docs (Within 3 Days — Restricted I-9 Vault)',
            stateRule: 'ALL',
            isI9Vault: true,
            retentionDate: i9Ret,
            requiredBeforeSchedule: true,
            completed: isCompleted,
            completedOn: isCompleted ? new Date() : null,
          },
          {
            employeeId: upserted.id,
            taskType: 'HANDBOOK_UNIFORM_DRUG',
            title: '6. Handbook Ack, Uniform Deduction, Drug Test & Open-Check Contract',
            stateRule: 'ALL',
            isI9Vault: false,
            requiredBeforeSchedule: true,
            completed: isCompleted,
            completedOn: isCompleted ? new Date() : null,
          },
        ],
      });
    }
  }

  // Seed Cash Advance for Maria Gonzalez ($250 recovered over 4 pay periods = $62.50/period, FR-3.10)
  const existingAdv = await prisma.advance.count({
    where: { employeeId: empMap['XF-7916-1041'].id },
  });
  if (existingAdv === 0) {
    await prisma.advance.create({
      data: {
        employeeId: empMap['XF-7916-1041'].id,
        storeId: storeMap['7916'].id,
        originalAmount: 250.0,
        totalInstallments: 4,
        installmentAmount: 62.5,
        remainingBalance: 187.5,
        notes: 'Cash advance from Week 45 paid out; $62.50 deducted per bi-weekly EPI run',
        status: 'ACTIVE',
      },
    });
  }

  // Seed Bi-Weekly Pay Periods (ADP Week 45, P/E 10/28/2026, Pay 11/05/2026) across all 5 stores (FR-3.02)
  for (const sNo of ['7916', '8615', '7631', '8594', '9318']) {
    const st = storeMap[sNo];
    const pp = await prisma.payPeriod.upsert({
      where: {
        storeId_adpWeekNo: {
          storeId: st.id,
          adpWeekNo: 45,
        },
      },
      update: {},
      create: {
        entityId: st.entityId,
        storeId: st.id,
        startOn: new Date('2026-10-15T07:00:00Z'),
        endOn: new Date('2026-10-28T07:00:00Z'),
        payDate: new Date('2026-11-05T12:00:00Z'),
        adpWeekNo: 45,
        label: 'ADP Week 45 (P/E 10/28/2026, Pay Date 11/05/2026)',
        grossPay: 17840.5,
        employerTaxes: 1580.2,
        sutaRate: 1.85,
        status: 'OPEN',
      },
    });

    const existingPl = await prisma.payrollLine.count({ where: { payPeriodId: pp.id } });
    if (existingPl === 0) {
      if (sNo === '7916') {
        await prisma.payrollLine.createMany({
          data: [
            // Maria Gonzalez — Job 5 Server (Compliant tipped row + Advance deduction $62.50)
            {
              payPeriodId: pp.id,
              employeeId: empMap['XF-7916-1041'].id,
              jobCode: '5',
              jobDesc: 'Server',
              tipped: true,
              rate: 2.13,
              masterRate: 2.13,
              regHours: 64.0,
              otHours: 4.0,
              chargedTips: 490.0,
              cashTips: 85.0,
              totalTips: 575.0,
              minWageRequired: 7.25,
              tipShortfall: 0,
              advanceDeduction: 62.5,
              hasUnmappedId: false,
              hasRateMismatch: false,
            },
            // Maria Gonzalez — Job 12 Host (Second job code in same period per FR-3.07)
            {
              payPeriodId: pp.id,
              employeeId: empMap['XF-7916-1041'].id,
              jobCode: '12',
              jobDesc: 'Host',
              tipped: false,
              rate: 11.0,
              masterRate: 11.0,
              regHours: 16.0,
              otHours: 0,
              chargedTips: 0,
              cashTips: 0,
              totalTips: 0,
              minWageRequired: 7.25,
              tipShortfall: 0,
              advanceDeduction: 0,
              hasUnmappedId: false,
              hasRateMismatch: false,
            },
            // Kayla Henderson — Exact Acceptance Criteria 8.3 test case:
            // "A server with 8 hours and $30 tips in a day is shown short of the $40.96 daily tip requirement ($10.96 shortfall)"
            {
              payPeriodId: pp.id,
              employeeId: empMap['XF-7916-1048'].id,
              jobCode: '5',
              jobDesc: 'Server',
              tipped: true,
              rate: 2.13,
              masterRate: 2.13,
              regHours: 8.0,
              otHours: 0,
              chargedTips: 25.0,
              cashTips: 5.0,
              totalTips: 30.0,
              minWageRequired: 7.25,
              tipShortfall: 10.96, // $40.96 required tip credit - $30.00 tips = $10.96 make-up earning!
              advanceDeduction: 0,
              hasUnmappedId: false,
              hasRateMismatch: false,
            },
            // Roberto Sanchez — Job 4 Cook
            {
              payPeriodId: pp.id,
              employeeId: empMap['XF-7916-1055'].id,
              jobCode: '4',
              jobDesc: 'Cook',
              tipped: false,
              rate: 13.5,
              masterRate: 13.5,
              regHours: 80.0,
              otHours: 6.0,
              chargedTips: 0,
              cashTips: 0,
              totalTips: 0,
              minWageRequired: 7.25,
              tipShortfall: 0,
              advanceDeduction: 0,
              hasUnmappedId: false,
              hasRateMismatch: false,
            },
          ],
        });
      } else if (sNo === '8615') {
        // Unmapped employee on #8615 to demonstrate FR-3.05 export block
        await prisma.payrollLine.create({
          data: {
            payPeriodId: pp.id,
            employeeId: empMap['XF-8615-2019'].id,
            jobCode: '5',
            jobDesc: 'Server',
            tipped: true,
            rate: 2.13,
            masterRate: 2.13,
            regHours: 40.0,
            otHours: 0,
            chargedTips: 260.0,
            cashTips: 40.0,
            totalTips: 300.0,
            minWageRequired: 7.25,
            tipShortfall: 0,
            advanceDeduction: 0,
            hasUnmappedId: true, // Blocks export until mapped!
            hasRateMismatch: false,
          },
        });
      } else if (sNo === '7631') {
        await prisma.payrollLine.create({
          data: {
            payPeriodId: pp.id,
            employeeId: empMap['XF-7631-3011'].id,
            jobCode: '55',
            jobDesc: 'Diamond Shift Coord.',
            tipped: false,
            rate: 15.0,
            masterRate: 15.0,
            regHours: 80.0,
            otHours: 4.0,
            chargedTips: 0,
            cashTips: 0,
            totalTips: 0,
            minWageRequired: 7.25,
            tipShortfall: 0,
            advanceDeduction: 0,
            hasUnmappedId: false,
            hasRateMismatch: false,
          },
        });
      } else if (sNo === '8594') {
        await prisma.payrollLine.create({
          data: {
            payPeriodId: pp.id,
            employeeId: empMap['XF-8594-4022'].id,
            jobCode: '4',
            jobDesc: 'Cook',
            tipped: false,
            rate: 13.5,
            masterRate: 13.5,
            regHours: 72.0,
            otHours: 0,
            chargedTips: 0,
            cashTips: 0,
            totalTips: 0,
            minWageRequired: 7.25,
            tipShortfall: 0,
            advanceDeduction: 0,
            hasUnmappedId: false,
            hasRateMismatch: false,
          },
        });
      } else if (sNo === '9318') {
        await prisma.payrollLine.create({
          data: {
            payPeriodId: pp.id,
            employeeId: empMap['XF-9318-5010'].id,
            jobCode: '5',
            jobDesc: 'Server',
            tipped: true,
            rate: 2.13,
            masterRate: 2.13,
            regHours: 76.0,
            otHours: 0,
            chargedTips: 520.0,
            cashTips: 90.0,
            totalTips: 610.0,
            minWageRequired: 7.25,
            tipShortfall: 0,
            advanceDeduction: 0,
            hasUnmappedId: false,
            hasRateMismatch: false,
          },
        });
      }
    }
  }

  // Seed Sample Applicant (FR-3.21)
  const existingApp = await prisma.applicant.count({ where: { storeId: storeMap['7916'].id } });
  if (existingApp === 0) {
    await prisma.applicant.createMany({
      data: [
        {
          storeId: storeMap['7916'].id,
          name: 'Tyler Jenkins',
          email: 'tyler.j@example.com',
          phone: '979-555-0192',
          position: 'Server',
          source: 'Store Hiring Email (Dennysbrenham@att.net)',
          status: 'APPLIED',
        },
        {
          storeId: storeMap['9318'].id,
          name: 'Monique Landry',
          email: 'monique.l@example.com',
          phone: '337-555-0144',
          position: 'Cook',
          source: 'Website Careers Page',
          status: 'APPLIED',
        },
      ],
    });
  }

  // Seed FOH/BOH 12-Hour Schedule Shifts for Store #7916 Week 45 (FR-3.15)
  const existingShifts = await prisma.scheduleShift.count({
    where: { storeId: storeMap['7916'].id, weekId: targetWeek45.id },
  });
  if (existingShifts === 0) {
    await prisma.scheduleShift.createMany({
      data: [
        {
          storeId: storeMap['7916'].id,
          weekId: targetWeek45.id,
          employeeId: empMap['XF-7916-1041'].id,
          date: new Date('2026-10-30T06:00:00Z'),
          shiftType: 'AM_6_TO_6',
          station: 'FOH_SERVER',
          scheduledHours: 12,
          hourlyRate: 2.13,
          laborCost: 25.56,
        },
        {
          storeId: storeMap['7916'].id,
          weekId: targetWeek45.id,
          employeeId: empMap['XF-7916-1055'].id,
          date: new Date('2026-10-30T06:00:00Z'),
          shiftType: 'AM_6_TO_6',
          station: 'BOH_COOK',
          scheduledHours: 12,
          hourlyRate: 13.5,
          laborCost: 162.0,
        },
      ],
    });
  }

  // ==========================================================================
  // 13. PHASE 4 SEEDING: DSR, 3PD Payouts, DFO Invoices, GL & Ownership
  // ==========================================================================

  // 13a. Standard Chart of Accounts across all 14 P&L Sections (FR-4.15)
  const glSpecs = [
    { code: '4000', name: 'Restaurant Dine-In & Carry-Out Sales', section: 'Revenue', isOperating: true },
    { code: '4100', name: '3PD Delivery & Virtual Brand Sales', section: 'Revenue', isOperating: true },
    { code: '5100', name: 'Food COGS (McLane Grocery & Bakery)', section: 'COGS', isOperating: true },
    { code: '5150', name: 'Produce COGS (Brothers Produce / Local)', section: 'COGS', isOperating: true },
    { code: '5200', name: 'Paper & Non-Food Supplies COGS', section: 'COGS', isOperating: true },
    { code: '6010', name: 'DFO Royalty (4.5%) & Brand Advertising (3%+1%)', section: "Denny's Corporate Fees", isOperating: true },
    { code: '6100', name: 'Crew & Management Payroll + Payroll Taxes (ADP)', section: 'Payroll and Benefits', isOperating: true },
    { code: '6200', name: 'Base Rent & Percentage Rent (Pilot/Flying J & Landlords)', section: 'Occupancy', isOperating: true },
    { code: '6300', name: 'Electricity, Gas, Water & Trash Utilities', section: 'Utilities', isOperating: true },
    { code: '6400', name: 'Property, Liability, Equipment Breakdown & Workers Comp (McGriff)', section: 'Insurance', isOperating: true },
    { code: '6500', name: 'Xenial POS, OLO, Verifone & ConverseNow Call Center', section: 'Technology and POS', isOperating: true },
    { code: '6600', name: 'Local Store Marketing & Google Ads', section: 'Advertising', isOperating: true },
    { code: '6700', name: 'DoorDash/UberEats/Grubhub Commissions & Fiserv Card Fees', section: 'Platform and Processing Fees', isOperating: true },
    { code: '6800', name: 'Back-Office, Solink Video & Accounting Software', section: 'Software', isOperating: true },
    { code: '6900', name: 'Ecolab Sanitation, NuCO2 Gas & Kitchen Repairs', section: 'Supplies and Maintenance', isOperating: true },
    { code: '6950', name: 'Licenses, Permits & Miscellaneous Operating', section: 'Other Operating', isOperating: true },
    { code: '8000', name: 'Owner Draws, Member Distributions & Ascentium/Simmons Debt Service', section: 'Non-Operating', isOperating: false },
  ];

  const glMap: Record<string, any> = {};
  for (const g of glSpecs) {
    const gl = await prisma.glAccount.upsert({
      where: { code: g.code },
      update: g,
      create: g,
    });
    glMap[g.code] = gl;
  }

  // 13b. Section 9.3 Acceptance Criterion 1:
  // "Brenham July 2026 DSR import shows Adjusted Net Sales $132,984.00, guests 9,181 and cash over/short -$76.80"
  const existingDsr = await prisma.dsrDay.count({ where: { storeId: storeMap['7916'].id } });
  if (existingDsr === 0) {
    const brenhamJulyDsr = await prisma.dsrDay.create({
      data: {
        storeId: storeMap['7916'].id,
        weekId: targetWeek45.id,
        date: new Date('2026-07-31T12:00:00Z'),
        reportLabel: 'Brenham #7916 — July 2026 DSR Archive (Section 9.3 AC-1)',
        isMonthlySummary: true,
        grossSales: 141890.5,
        discounts: 5842.0,
        comps: 1624.5,
        coupons: 980.0,
        voidedItems: 460.0,
        netSales: 133444.0,
        cpoAdjustments: -460.0,
        adjustedNetSales: 132984.0, // Exact Section 9.3 AC-1 ($132,984.00)
        salesTax: 10971.18, // 8.25% TX Sales Tax
        creditTipsReceived: 16420.0,
        creditTipsPaid: 16420.0,
        guests: 9181, // Exact Section 9.3 AC-1 (9,181 guests)
        checks: 5412,
        cashDue: 24680.0,
        cashDeposited: 24603.2,
        bankDeposited: 24603.2,
        cashOverShort: -76.8, // Exact Section 9.3 AC-1 (-$76.80)
        beverageIncidencePct: 66.4,
        appetizerIncidencePct: 19.5,
        dessertIncidencePct: 12.1,
        addOnIncidencePct: 24.3,
      },
    });

    // FR-4.02: DSR Payments by Type (Cash, Cards & Virtual Brand Delivery Tenders)
    await prisma.dsrPayment.createMany({
      data: [
        { dsrDayId: brenhamJulyDsr.id, paymentType: 'Cash', isDeliveryTender: false, count: 1410, amount: 24680.0 },
        { dsrDayId: brenhamJulyDsr.id, paymentType: 'Visa', isDeliveryTender: false, count: 2150, amount: 52410.0 },
        { dsrDayId: brenhamJulyDsr.id, paymentType: 'Master Card', isDeliveryTender: false, count: 920, amount: 24180.0 },
        { dsrDayId: brenhamJulyDsr.id, paymentType: 'Amex', isDeliveryTender: false, count: 245, amount: 7820.0 },
        { dsrDayId: brenhamJulyDsr.id, paymentType: 'Discover', isDeliveryTender: false, count: 130, amount: 3490.0 },
        { dsrDayId: brenhamJulyDsr.id, paymentType: 'Debit', isDeliveryTender: false, count: 310, amount: 6940.0 },
        { dsrDayId: brenhamJulyDsr.id, paymentType: 'Gift Card', isDeliveryTender: false, count: 55, amount: 1120.0 },
        { dsrDayId: brenhamJulyDsr.id, paymentType: 'WebPayment (Denny\'s Online)', isDeliveryTender: false, count: 82, amount: 2194.0 },
        { dsrDayId: brenhamJulyDsr.id, paymentType: 'Door Dash (Denny\'s Core)', isDeliveryTender: true, count: 168, amount: 4850.0 },
        { dsrDayId: brenhamJulyDsr.id, paymentType: 'Doordash VRB / VRBUR / VRM (Burger Den & MeltDown)', isDeliveryTender: true, count: 74, amount: 2180.0 },
        { dsrDayId: brenhamJulyDsr.id, paymentType: 'Uber Eats (Core + VR / VRBUR / VRM)', isDeliveryTender: true, count: 68, amount: 2040.0 },
        { dsrDayId: brenhamJulyDsr.id, paymentType: 'GrubHub', isDeliveryTender: true, count: 38, amount: 1080.0 },
      ],
    });

    // FR-4.03: DSR Destination Mix
    await prisma.dsrDestination.createMany({
      data: [
        { dsrDayId: brenhamJulyDsr.id, destination: 'Dine In', guests: 7120, checks: 3680, netSales: 98420.0, guestCheckAvg: 13.82 },
        { dsrDayId: brenhamJulyDsr.id, destination: 'Carry Out', guests: 985, checks: 780, netSales: 14850.0, guestCheckAvg: 15.08 },
        { dsrDayId: brenhamJulyDsr.id, destination: 'Online (OLO)', guests: 412, checks: 340, netSales: 7184.0, guestCheckAvg: 17.44 },
        { dsrDayId: brenhamJulyDsr.id, destination: 'Delivery (Denny\'s)', guests: 390, checks: 358, netSales: 7690.0, guestCheckAvg: 19.72 },
        { dsrDayId: brenhamJulyDsr.id, destination: 'Burger Den', guests: 142, checks: 132, netSales: 2540.0, guestCheckAvg: 17.89 },
        { dsrDayId: brenhamJulyDsr.id, destination: 'VR Melts (MeltDown)', guests: 88, checks: 82, netSales: 1560.0, guestCheckAvg: 17.73 },
        { dsrDayId: brenhamJulyDsr.id, destination: 'Banda Burrito', guests: 44, checks: 40, netSales: 740.0, guestCheckAvg: 16.82 },
      ],
    });

    // FR-4.04: DSR Discount & Comp Codes with Walk Out / Manager Meal threshold alerts
    await prisma.dsrDiscount.createMany({
      data: [
        { dsrDayId: brenhamJulyDsr.id, code: 'AARP 15%', count: 615, amount: 2410.5, exceedsThreshold: false },
        { dsrDayId: brenhamJulyDsr.id, code: 'Military / First Responder', count: 185, amount: 812.0, exceedsThreshold: false },
        { dsrDayId: brenhamJulyDsr.id, code: 'Police', count: 64, amount: 340.0, exceedsThreshold: false },
        { dsrDayId: brenhamJulyDsr.id, code: 'MGR Meals', count: 96, amount: 1185.0, exceedsThreshold: true },
        { dsrDayId: brenhamJulyDsr.id, code: 'EMP MEAL DIS', count: 210, amount: 1294.5, exceedsThreshold: false },
        { dsrDayId: brenhamJulyDsr.id, code: 'Rewards in-store / online', count: 318, amount: 1860.0, exceedsThreshold: false },
        { dsrDayId: brenhamJulyDsr.id, code: 'Walk Out', count: 19, amount: 544.5, exceedsThreshold: true },
      ],
    });

    // Seed DSR records for the other 4 stores so every store has DSR analytics ready
    const otherStoresDsr = [
      { no: '8615', label: 'Brookshire #8615 — Week 26 DSR (06/24/2026)', adjSales: 28132.49, guests: 1940, checks: 1120, cashDue: 5410, overShort: -12.5 },
      { no: '7631', label: 'College Station #7631 — Week 45 DSR', adjSales: 38650.0, guests: 2680, checks: 1490, cashDue: 6820, overShort: 0.0 },
      { no: '8594', label: 'Tulsa #8594 — Week 45 DSR', adjSales: 31420.0, guests: 2190, checks: 1240, cashDue: 5890, overShort: -15.0 },
      { no: '9318', label: 'Lake Charles #9318 — Week 45 DSR', adjSales: 27890.0, guests: 1895, checks: 1080, cashDue: 5120, overShort: 0.0 },
    ];
    for (const d of otherStoresDsr) {
      await prisma.dsrDay.create({
        data: {
          storeId: storeMap[d.no].id,
          weekId: targetWeek45.id,
          date: new Date('2026-10-30T12:00:00Z'),
          reportLabel: d.label,
          isMonthlySummary: false,
          grossSales: Number((d.adjSales * 1.06).toFixed(2)),
          discounts: Number((d.adjSales * 0.04).toFixed(2)),
          comps: Number((d.adjSales * 0.02).toFixed(2)),
          netSales: d.adjSales,
          adjustedNetSales: d.adjSales,
          salesTax: Number((d.adjSales * 0.0825).toFixed(2)),
          creditTipsReceived: Number((d.adjSales * 0.12).toFixed(2)),
          creditTipsPaid: Number((d.adjSales * 0.12).toFixed(2)),
          guests: d.guests,
          checks: d.checks,
          cashDue: d.cashDue,
          cashDeposited: Number((d.cashDue + d.overShort).toFixed(2)),
          bankDeposited: Number((d.cashDue + d.overShort).toFixed(2)),
          cashOverShort: d.overShort,
        },
      });
    }
  }

  // 13c. Bank Accounts & Bank/Amex Transactions (FR-4.14)
  const existingBanks = await prisma.bankAccount.count();
  const bankAcctMap: Record<string, any> = {};
  if (existingBanks === 0) {
    const bankDefs = [
      { code: '0N3', storeNo: '7916', bankName: 'Brenham National Bank Operating', accountType: 'CHECKING', last4: '4401', balance: 148920.5 },
      { code: '0N4', storeNo: '8615', bankName: 'Stellar Bank Operating', accountType: 'CHECKING', last4: '7712', balance: 96450.0 },
      { code: 'JW1', storeNo: '7631', bankName: 'PNC Bank Operating', accountType: 'CHECKING', last4: '3308', balance: 184210.75 },
      { code: 'R4Z', storeNo: '8594', bankName: 'Simmons Bank Operating', accountType: 'CHECKING', last4: '8920', balance: 112340.2 },
      { code: 'RLU', storeNo: '9318', bankName: 'PNC Bank Louisiana Operating', accountType: 'CHECKING', last4: '5519', balance: 88740.0 },
    ];

    for (const b of bankDefs) {
      const acct = await prisma.bankAccount.create({
        data: {
          entityId: entityMap[b.code].id,
          bankName: b.bankName,
          accountType: b.accountType,
          last4: b.last4,
          currentBalance: b.balance,
        },
      });
      bankAcctMap[b.storeNo] = acct;

      // Seed representative monthly P&L transactions per store/entity so Entity & Consolidated P&L work out of the box (FR-4.14, FR-4.16)
      const st = storeMap[b.storeNo];
      const baseRev = b.storeNo === '7916' ? 132984.0 : b.storeNo === '7631' ? 154600.0 : b.storeNo === '8594' ? 125680.0 : b.storeNo === '8615' ? 112529.96 : 111560.0;

      await prisma.bankTxn.createMany({
        data: [
          {
            bankAccountId: acct.id,
            entityId: entityMap[b.code].id,
            storeId: st.id,
            date: new Date('2026-10-31T12:00:00Z'),
            payee: 'POS Card & Cash Settlement Batch',
            description: 'Monthly Dine-In, Carry-Out & Card Settlement Deposits',
            amount: Number((baseRev * 0.92).toFixed(2)),
            glAccountId: glMap['4000'].id,
            autoCategorizedByRule: 'POS / Merchant Settlement -> Revenue (4000)',
            matchedObjectType: 'CASH_DEPOSIT',
          },
          {
            bankAccountId: acct.id,
            entityId: entityMap[b.code].id,
            storeId: st.id,
            date: new Date('2026-10-31T12:00:00Z'),
            payee: 'DoorDash / UberEats / Grubhub Payouts',
            description: '3PD Delivery Payout Deposits (Matched to Payout Statements)',
            amount: b.storeNo === '7916' ? 3566.15 : Number((baseRev * 0.08).toFixed(2)),
            glAccountId: glMap['4100'].id,
            autoCategorizedByRule: 'DoorDash Inc -> 3PD Revenue (4100)',
            matchedObjectType: 'DELIVERY_PAYOUT',
          },
          {
            bankAccountId: acct.id,
            entityId: entityMap[b.code].id,
            storeId: st.id,
            date: new Date('2026-10-28T12:00:00Z'),
            payee: 'McLane Foodservice',
            description: 'Weekly McLane Grocery & Bakery Drafts',
            amount: -Number((baseRev * 0.235).toFixed(2)),
            glAccountId: glMap['5100'].id,
            autoCategorizedByRule: 'McLane -> Food COGS (5100)',
            matchedObjectType: 'VENDOR_INVOICE',
          },
          {
            bankAccountId: acct.id,
            entityId: entityMap[b.code].id,
            storeId: st.id,
            date: new Date('2026-10-29T12:00:00Z'),
            payee: 'Brothers Produce',
            description: 'Weekly Fresh Produce Deliveries',
            amount: -Number((baseRev * 0.032).toFixed(2)),
            glAccountId: glMap['5150'].id,
            autoCategorizedByRule: 'Brothers Produce -> Produce COGS (5150)',
            matchedObjectType: 'VENDOR_INVOICE',
          },
          {
            bankAccountId: acct.id,
            entityId: entityMap[b.code].id,
            storeId: st.id,
            date: new Date('2026-10-30T12:00:00Z'),
            payee: 'ADP Payroll & Tax Draft',
            description: `ADP Bi-Weekly Payroll & Employer Taxes (Co Code ${b.code})`,
            amount: -Number((baseRev * 0.278).toFixed(2)),
            glAccountId: glMap['6100'].id,
            autoCategorizedByRule: 'ADP -> Payroll and Benefits (6100)',
            matchedObjectType: 'PAYROLL_RUN',
          },
          {
            bankAccountId: acct.id,
            entityId: entityMap[b.code].id,
            storeId: st.id,
            date: new Date('2026-10-25T12:00:00Z'),
            payee: 'DFO LLC / Denny\'s Corporate',
            description: 'Weekly DFO Royalty (4.5%), Advertising (3.0%), BBF (1.0%) & Tech Fees',
            amount: -Number((baseRev * 0.088).toFixed(2)),
            glAccountId: glMap['6010'].id,
            autoCategorizedByRule: 'DFO LLC -> Denny\'s Corporate Fees (6010)',
            matchedObjectType: 'DFO_INVOICE',
          },
          {
            bankAccountId: acct.id,
            entityId: entityMap[b.code].id,
            storeId: st.id,
            date: new Date('2026-10-15T12:00:00Z'),
            payee: b.storeNo === '8594' ? 'Pilot Travel Centers LLC (Flying J)' : 'Commercial Landlord / Property Tax Escrow',
            description: 'Monthly Occupancy & Base/Percentage Rent',
            amount: -Number((baseRev * 0.065).toFixed(2)),
            glAccountId: glMap['6200'].id,
            autoCategorizedByRule: 'Landlord / Pilot -> Occupancy (6200)',
          },
          {
            bankAccountId: acct.id,
            entityId: entityMap[b.code].id,
            storeId: st.id,
            date: new Date('2026-10-18T12:00:00Z'),
            payee: 'Entergy / CenterPoint / City Utilities',
            description: 'Monthly Electric, Gas & Water Utilities',
            amount: -Number((baseRev * 0.042).toFixed(2)),
            glAccountId: glMap['6300'].id,
            autoCategorizedByRule: 'Utility Provider -> Utilities (6300)',
          },
          {
            bankAccountId: acct.id,
            entityId: entityMap[b.code].id,
            storeId: st.id,
            date: new Date('2026-10-20T12:00:00Z'),
            payee: 'McGriff Insurance Services',
            description: 'Commercial Package, Equipment Breakdown & Workers Comp Premium',
            amount: -Number((baseRev * 0.019).toFixed(2)),
            glAccountId: glMap['6400'].id,
            autoCategorizedByRule: 'McGriff -> Insurance (6400)',
          },
          {
            bankAccountId: acct.id,
            entityId: entityMap[b.code].id,
            storeId: st.id,
            date: new Date('2026-10-22T12:00:00Z'),
            payee: 'Ecolab & NuCO2 LLC',
            description: 'Dishmachine Sanitation Lease & Beverage CO2 Bulk Fill',
            amount: -Number((baseRev * 0.024).toFixed(2)),
            glAccountId: glMap['6900'].id,
            autoCategorizedByRule: 'Ecolab / NuCO2 -> Supplies and Maintenance (6900)',
          },
          {
            bankAccountId: acct.id,
            entityId: entityMap[b.code].id,
            storeId: st.id,
            date: new Date('2026-10-28T12:00:00Z'),
            payee: 'Ascentium Capital / Owner Distribution',
            description: 'Equipment Note Payment & Non-Operating Member Draw (Excluded from Operating Income)',
            amount: -3250.0,
            glAccountId: glMap['8000'].id,
            autoCategorizedByRule: 'Owner Draw / Loan -> Non-Operating (8000)',
          },
        ],
      });
    }
  }

  // 13d. Section 9.3 Acceptance Criterion 2:
  // "For one DoorDash payout, subtotal - fees - error charges + adjustments equals the net total and the matching bank deposit."
  // Let's seed DoorDash, UberEats & Grubhub payouts across brands (Denny's, Burger Den, MeltDown, Banda Burrito)
  const existingPayouts = await prisma.deliveryPayout.count();
  if (existingPayouts === 0) {
    // Exact AC-2 Payout for Brenham #7916:
    // Subtotal $4,850.00 - Commission $970.00 - Processing Fee $145.50 - Marketing Fee $120.00 - Error Charges $88.35 + Adjustments $40.00 = Net Total $3,566.15 (matches bank deposit $3,566.15!)
    const ddBrenham = await prisma.deliveryPayout.create({
      data: {
        storeId: storeMap['7916'].id,
        weekId: targetWeek45.id,
        platform: 'DOORDASH',
        brand: "Denny's",
        merchantStoreId: 'DD-MERCH-7916-CORE',
        payoutDate: new Date('2026-10-31T12:00:00Z'),
        subtotal: 4850.0,
        tax: 400.13,
        commission: 970.0,
        commissionTax: 0,
        processingFee: 145.5,
        marketingFee: 120.0,
        merchantFundedDiscount: 0,
        platformFundedDiscount: 65.0,
        errorCharges: 88.35,
        adjustments: 40.0,
        netTotal: 3566.15, // 4850.00 - (970.00 + 145.50 + 120.00) - 88.35 + 40.00 = 3566.15
        dsrTenderAmount: 4850.0,
        gapPct: 0.0,
        hasGapAlert: false,
      },
    });

    // Seed Delivery Dispute Queue items (FR-4.10)
    await prisma.deliveryOrder.createMany({
      data: [
        {
          payoutId: ddBrenham.id,
          externalOrderId: 'DD-992814-A',
          posOrderId: 'XEN-44102',
          orderDate: new Date('2026-10-29T18:30:00Z'),
          brand: "Denny's",
          status: 'ERROR_CHARGE',
          paidByPlatform: false,
          subtotal: 46.8,
          fees: 9.36,
          errorCharge: 28.5,
          netAmount: 8.94,
          disputeStatus: 'OPEN',
          disputeReason: 'Customer claimed missing Lumberjack Slam pancakes; Solink BOH bagging camera shows all 3 containers sealed.',
          amountRecovered: 0,
        },
        {
          payoutId: ddBrenham.id,
          externalOrderId: 'DD-992890-B',
          posOrderId: 'XEN-44189',
          orderDate: new Date('2026-10-30T21:15:00Z'),
          brand: 'Burger Den',
          status: 'CANCELLED_UNPAID',
          paidByPlatform: false,
          subtotal: 38.4,
          fees: 7.68,
          errorCharge: 38.4,
          netAmount: -7.68,
          disputeStatus: 'DISPUTED',
          disputeReason: 'Order cooked and bagged before Dasher cancelled; Paid = false flagged by FR-4.10.',
          amountRecovered: 0,
        },
        {
          payoutId: ddBrenham.id,
          externalOrderId: 'DD-992511-C',
          posOrderId: 'XEN-43990',
          orderDate: new Date('2026-10-27T12:10:00Z'),
          brand: 'MeltDown',
          status: 'AVOIDABLE_WAIT',
          paidByPlatform: true,
          subtotal: 52.0,
          fees: 10.4,
          errorCharge: 21.45,
          netAmount: 20.15,
          disputeStatus: 'WON',
          disputeReason: 'Disputed avoidable Dasher wait charge; won $21.45 credit adjustment.',
          amountRecovered: 21.45,
        },
      ],
    });

    // Seed Virtual Brand Payout with > 2% DSR Tender Gap Alert (FR-4.11)
    await prisma.deliveryPayout.createMany({
      data: [
        {
          storeId: storeMap['7916'].id,
          weekId: targetWeek45.id,
          platform: 'DOORDASH',
          brand: 'Burger Den',
          merchantStoreId: 'DD-MERCH-7916-VRBUR',
          payoutDate: new Date('2026-10-31T12:00:00Z'),
          subtotal: 2095.0,
          tax: 172.84,
          commission: 419.0,
          processingFee: 62.85,
          marketingFee: 50.0,
          errorCharges: 24.0,
          adjustments: 0,
          netTotal: 1539.15,
          dsrTenderAmount: 2180.0, // Gap = (2180 - 2095) / 2180 = 3.90% (> 2% threshold -> Alert!)
          gapPct: 3.9,
          hasGapAlert: true,
        },
        {
          storeId: storeMap['7916'].id,
          weekId: targetWeek45.id,
          platform: 'UBEREATS',
          brand: 'MeltDown',
          merchantStoreId: 'UE-7916-VRMELTS',
          payoutDate: new Date('2026-10-31T12:00:00Z'),
          subtotal: 2030.0,
          tax: 167.48,
          commission: 406.0,
          processingFee: 60.9,
          marketingFee: 40.0,
          errorCharges: 18.0,
          adjustments: 15.0,
          netTotal: 1520.1,
          dsrTenderAmount: 2040.0,
          gapPct: 0.49,
          hasGapAlert: false,
        },
        {
          storeId: storeMap['7916'].id,
          weekId: targetWeek45.id,
          platform: 'GRUBHUB',
          brand: 'Banda Burrito',
          merchantStoreId: 'GH-7916-BANDA',
          payoutDate: new Date('2026-10-31T12:00:00Z'),
          subtotal: 1080.0,
          tax: 89.1,
          commission: 216.0,
          processingFee: 32.4,
          marketingFee: 0,
          errorCharges: 0,
          adjustments: 0,
          netTotal: 831.6,
          dsrTenderAmount: 1080.0,
          gapPct: 0.0,
          hasGapAlert: false,
        },
      ],
    });
  }

  // 13e. Section 9.3 Acceptance Criterion 3:
  // "The Brookshire 06/24/2026 DFO invoice royalty equals 4.5% of $28,132.49 ($1,265.96)."
  const existingDfo = await prisma.dfoInvoice.count();
  if (existingDfo === 0) {
    const brookshireDfo = await prisma.dfoInvoice.create({
      data: {
        storeId: storeMap['8615'].id,
        weekId: targetWeek45.id,
        restaurantNo: '248615',
        invoiceNo: 'DFO-248615-20260624',
        invoiceDate: new Date('2026-06-24T12:00:00Z'),
        salesBase: 28132.49, // Exact Section 9.3 AC-3 ($28,132.49)
        dsrNetSalesCompare: 28132.49,
        royaltyRate: 4.5,
        royaltyCalculated: 1265.96, // Exact 4.5% of $28,132.49 = $1,265.96!
        royaltyBilled: 1265.96,
        advertisingRate: 3.0,
        advertisingCalculated: 843.97, // 3.0% of $28,132.49 = $843.97
        advertisingBilled: 843.97,
        bbfRate: 1.0,
        bbfCalculated: 281.32, // 1.0% of $28,132.49 = $281.32
        bbfBilled: 281.32,
        totalInvoiceAmount: 2989.1,
        hasVarianceFlag: false,
        varianceNotes: 'Verified: Royalty ($1,265.96), Advertising ($843.97) and BBF ($281.32) match DSR Net Sales base $28,132.49 to the cent.',
      },
    });

    await prisma.dfoInvoiceLine.createMany({
      data: [
        { invoiceId: brookshireDfo.id, lineType: 'ROYALTY_4_5', description: 'Franchise Royalty Fee (4.5% of $28,132.49)', ratePct: 4.5, amount: 1265.96 },
        { invoiceId: brookshireDfo.id, lineType: 'ADVERTISING_3_0', description: 'Brand Building Fund / Advertising (3.0%)', ratePct: 3.0, amount: 843.97 },
        { invoiceId: brookshireDfo.id, lineType: 'BBF_1_0', description: 'Additional BBF Co-Op Investment (1.0%)', ratePct: 1.0, amount: 281.32 },
        { invoiceId: brookshireDfo.id, lineType: 'HELP_DESK', description: 'Restaurant Technology Help Desk Support', ratePct: null, amount: 85.0 },
        { invoiceId: brookshireDfo.id, lineType: 'CONVERSENOW_CALL_CENTER', description: 'ConverseNow AI Voice Order Call Center', ratePct: null, amount: 115.0 },
        { invoiceId: brookshireDfo.id, lineType: 'FISERV_DEBIT_PIN', description: 'Fiserv Debit & PIN Transaction Processing', ratePct: null, amount: 142.85 },
        { invoiceId: brookshireDfo.id, lineType: 'TRANSARMOR', description: 'TransArmor PCI Encryption & Tokenization', ratePct: null, amount: 35.0 },
        { invoiceId: brookshireDfo.id, lineType: 'VERIFONE', description: 'Verifone Payment Gateway Fee', ratePct: null, amount: 28.0 },
        { invoiceId: brookshireDfo.id, lineType: 'OLO_SUBSCRIPTION', description: 'OLO Online Ordering & Rails Transaction Fees (Denny\'s + Virtual Brands)', ratePct: null, amount: 97.0 },
        { invoiceId: brookshireDfo.id, lineType: 'XENIAL_POS_MAINT', description: 'Xenial POS Hardware & Software Maintenance', ratePct: null, amount: 95.0 },
      ],
    });

    // Also seed Brenham #7916 and Tulsa #8594 (with Pilot/Flying J % rent and a variance flag demo)
    const tulsaDfo = await prisma.dfoInvoice.create({
      data: {
        storeId: storeMap['8594'].id,
        weekId: targetWeek45.id,
        restaurantNo: '248594',
        invoiceNo: 'DFO-248594-20261030',
        invoiceDate: new Date('2026-10-30T12:00:00Z'),
        salesBase: 31890.0,
        dsrNetSalesCompare: 31420.0, // $470.00 variance vs DSR!
        royaltyRate: 4.5,
        royaltyCalculated: 1413.9,
        royaltyBilled: 1435.05,
        advertisingRate: 3.0,
        advertisingCalculated: 942.6,
        advertisingBilled: 956.7,
        bbfRate: 1.0,
        bbfCalculated: 314.2,
        bbfBilled: 318.9,
        totalInvoiceAmount: 4895.65,
        hasVarianceFlag: true,
        varianceNotes: 'Variance Alert (FR-4.13): DFO billed on $31,890.00 sales base vs DSR Adjusted Net Sales $31,420.00 (+$21.15 Royalty variance due to unadjusted CPO voids).',
      },
    });

    await prisma.dfoInvoiceLine.createMany({
      data: [
        { invoiceId: tulsaDfo.id, lineType: 'ROYALTY_4_5', description: 'Franchise Royalty Fee (4.5%)', ratePct: 4.5, amount: 1435.05 },
        { invoiceId: tulsaDfo.id, lineType: 'ADVERTISING_3_0', description: 'Brand Advertising (3.0%)', ratePct: 3.0, amount: 956.7 },
        { invoiceId: tulsaDfo.id, lineType: 'BBF_1_0', description: 'Additional BBF Investment (1.0%)', ratePct: 1.0, amount: 318.9 },
        { invoiceId: tulsaDfo.id, lineType: 'PILOT_FLYING_J_PCT_RENT', description: 'Pilot / Flying J Travel Center Percentage Rent Draft', ratePct: 6.0, amount: 1885.0 },
        { invoiceId: tulsaDfo.id, lineType: 'XENIAL_POS_MAINT', description: 'Xenial POS, OLO & Fiserv Bundle', ratePct: null, amount: 300.0 },
      ],
    });
  }

  // 13f. Entity Ownership Register (FR-4.20 — includes planned share transfer in Buckwise LLC)
  const existingOwners = await prisma.entityOwner.count();
  if (existingOwners === 0) {
    await prisma.entityOwner.createMany({
      data: [
        {
          entityId: entityMap['0N3'].id,
          ownerName: 'Shahzad Managing Member (HRSA LLC)',
          ownershipPct: 100.0,
          shareClass: 'Class A Membership Units',
          effectiveOn: new Date('2018-04-01T00:00:00Z'),
          transferStatus: 'ACTIVE',
          transferNotes: '100% Managing Member; owns Store #7916 Brenham operating entity and real estate.',
          documentFileName: 'HRSA_LLC_Operating_Agreement_2018.pdf',
          k1SupportNotes: '1120-S / Schedule K-1 100% allocation.',
        },
        {
          entityId: entityMap['0N4'].id,
          ownerName: 'Shahzad Principal Shareholder (CAH Investments Inc)',
          ownershipPct: 100.0,
          shareClass: 'Common Stock',
          effectiveOn: new Date('2019-08-15T00:00:00Z'),
          transferStatus: 'ACTIVE',
          transferNotes: '100% Shareholder; operates Store #8615 Brookshire and carries Texas Workers Comp master policy.',
          documentFileName: 'CAH_Investments_Bylaws_1120S.pdf',
          k1SupportNotes: 'Form 1120-S K-1 100% allocation.',
        },
        {
          entityId: entityMap['JW1'].id,
          ownerName: 'Shahzad Managing Member (Buckwise LLC)',
          ownershipPct: 85.0,
          shareClass: 'Class A Membership Units',
          effectiveOn: new Date('2020-02-01T00:00:00Z'),
          transferStatus: 'PLANNED_TRANSFER',
          transferNotes: 'FR-4.20: Planned 15% membership interest transfer in Buckwise LLC (#7631 College Station) to Operating Partner effective Q4 2026 pending DFO franchisor consent.',
          documentFileName: 'Buckwise_LLC_Share_Transfer_TermSheet_2026.pdf',
          k1SupportNotes: 'Pro-rata per-day allocation required on 2026 Form 1120-S / K-1 upon transfer closing.',
        },
        {
          entityId: entityMap['JW1'].id,
          ownerName: 'Operating Partner Minority Member (Buckwise LLC)',
          ownershipPct: 15.0,
          shareClass: 'Class B Operating Units',
          effectiveOn: new Date('2026-11-01T00:00:00Z'),
          transferStatus: 'PLANNED_TRANSFER',
          transferNotes: 'Incoming 15% partner in Buckwise LLC (#7631 College Station) under FR-4.20 share transfer schedule.',
          documentFileName: 'Buckwise_LLC_Assignment_Of_Membership_Interest.pdf',
          k1SupportNotes: '15% K-1 allocation from effective transfer date.',
        },
        {
          entityId: entityMap['R4Z'].id,
          ownerName: 'Shahzad Managing Member (Buckwise Tulsa LLC)',
          ownershipPct: 100.0,
          shareClass: 'Membership Units',
          effectiveOn: new Date('2022-06-01T00:00:00Z'),
          transferStatus: 'ACTIVE',
          transferNotes: '100% Member; operates Store #8594 Tulsa OK on Pilot/Flying J property.',
          documentFileName: 'Buckwise_Tulsa_Operating_Agreement.pdf',
          k1SupportNotes: '100% Oklahoma + Federal K-1 allocation.',
        },
        {
          entityId: entityMap['RLU'].id,
          ownerName: 'Shahzad Managing Member (HNMM Investments LLC)',
          ownershipPct: 100.0,
          shareClass: 'Membership Units',
          effectiveOn: new Date('2021-10-01T00:00:00Z'),
          transferStatus: 'ACTIVE',
          transferNotes: '100% Member; operates Store #9318 Lake Charles LA.',
          documentFileName: 'HNMM_Investments_LA_Articles.pdf',
          k1SupportNotes: '100% Louisiana + Federal K-1 allocation.',
        },
      ],
    });
  }

  // ==========================================================================
  // 14. PHASE 5 SEEDING: KPIs, Reviews, Audits, Equipment, Leases, Mktg & M&A
  // ==========================================================================

  // 14a. Monthly KPI Scorecards vs DMA Average & System Top 20% (FR-5.01)
  const existingKpis = await prisma.kpiSnapshot.count();
  if (existingKpis === 0) {
    const kpiRows = [
      { no: '7916', q: 1, auv: 1745000, l12m: 1710000, compS: 5.4, compT: 2.8, offP: 11.2, bbi: 87.4, food: 88.5, svc: 86.2, goog: 4.5, comp10k: 1.4, rra: 94.2, rraCrit: 0, ign: 95.0 },
      { no: '8615', q: 2, auv: 1495000, l12m: 1460000, compS: 3.1, compT: 1.1, offP: 8.5, bbi: 83.1, food: 84.0, svc: 82.1, goog: 4.2, comp10k: 2.3, rra: 90.5, rraCrit: 0, ign: 91.0 },
      { no: '7631', q: 1, auv: 1920000, l12m: 1875000, compS: 7.8, compT: 4.5, offP: 14.6, bbi: 88.9, food: 90.1, svc: 87.8, goog: 4.6, comp10k: 1.1, rra: 95.8, rraCrit: 0, ign: 96.0 },
      { no: '8594', q: 3, auv: 1580000, l12m: 1540000, compS: 1.9, compT: -0.4, offP: 7.2, bbi: 79.4, food: 81.2, svc: 77.5, goog: 3.9, comp10k: 3.4, rra: 86.0, rraCrit: 1, ign: 84.0 },
      { no: '9318', q: 2, auv: 1460000, l12m: 1435000, compS: 2.7, compT: 0.9, offP: 9.1, bbi: 82.8, food: 84.5, svc: 81.0, goog: 4.3, comp10k: 2.0, rra: 91.0, rraCrit: 0, ign: 92.0 },
    ];
    for (const k of kpiRows) {
      await prisma.kpiSnapshot.create({
        data: {
          storeId: storeMap[k.no].id,
          monthLabel: '2026-10',
          quintile: k.q,
          auv: k.auv,
          l12mSales: k.l12m,
          compSalesPct: k.compS,
          compTrafficPct: k.compT,
          offPremiseGrowthPct: k.offP,
          bbiOverall: k.bbi,
          bbiFood: k.food,
          bbiService: k.svc,
          googleRating: k.goog,
          complaintsPer10k: k.comp10k,
          rraScore: k.rra,
          rraCriticalCount: k.rraCrit,
          igniteCompletionPct: k.ign,
          dmaAvgBbi: 80.5,
          systemTop20Bbi: 89.0,
        },
      });
    }
  }

  // 14b. Speed of Service & Day-Part Sales Pattern (FR-5.02 & FR-5.03)
  const existingSpeed = await prisma.speedOfServiceLog.count();
  if (existingSpeed === 0) {
    await prisma.speedOfServiceLog.createMany({
      data: [
        { storeId: storeMap['7916'].id, daypart: 'Breakfast (6am–11am)', tableTurnMin: 36.5, ticketTimeMin: 9.8, cookTimeMin: 8.9, winTheWeekendTicketMin: 10.4, hourlyChecks: 42, hourlySales: 765.0, checkAvg: 18.21, wowChangePct: 4.8 },
        { storeId: storeMap['7916'].id, daypart: 'Lunch (11am–4pm)', tableTurnMin: 38.2, ticketTimeMin: 10.5, cookTimeMin: 9.4, winTheWeekendTicketMin: 10.9, hourlyChecks: 31, hourlySales: 558.0, checkAvg: 18.0, wowChangePct: 3.1 },
        { storeId: storeMap['7916'].id, daypart: 'Dinner (4pm–10pm)', tableTurnMin: 41.2, ticketTimeMin: 11.4, cookTimeMin: 10.2, winTheWeekendTicketMin: 11.8, hourlyChecks: 27, hourlySales: 513.0, checkAvg: 19.0, wowChangePct: 2.2 },
        { storeId: storeMap['7916'].id, daypart: 'Late Night (10pm–6am)', tableTurnMin: 34.0, ticketTimeMin: 9.2, cookTimeMin: 8.4, winTheWeekendTicketMin: 9.9, hourlyChecks: 19, hourlySales: 315.0, checkAvg: 16.58, wowChangePct: 6.4 },
        { storeId: storeMap['7631'].id, daypart: 'Breakfast (6am–11am)', tableTurnMin: 35.8, ticketTimeMin: 9.4, cookTimeMin: 8.6, winTheWeekendTicketMin: 10.1, hourlyChecks: 48, hourlySales: 892.0, checkAvg: 18.58, wowChangePct: 8.2 },
        { storeId: storeMap['8594'].id, daypart: 'Breakfast (6am–11am)', tableTurnMin: 42.5, ticketTimeMin: 12.1, cookTimeMin: 10.9, winTheWeekendTicketMin: 12.6, hourlyChecks: 34, hourlySales: 612.0, checkAvg: 18.0, wowChangePct: -1.2 },
      ],
    });
  }

  // 14c. Google Reviews & Multi-Store Theme Matrix (FR-5.04)
  const existingReviews = await prisma.guestReview.count();
  if (existingReviews === 0) {
    await prisma.guestReview.createMany({
      data: [
        {
          storeId: storeMap['7916'].id,
          date: new Date('2026-10-29T14:00:00Z'),
          reviewerName: 'Brandon M.',
          stars: 5,
          serviceScore: 5,
          foodScore: 5,
          text: 'Fastest Grand Slam in Brenham! Remodeled dining room is spotless and Maria took great care of our family.',
          themeTags: ['Cleanliness', 'Value'],
          responseStatus: 'RESPONDED',
          responseText: 'Thank you Brandon! We will share your kind words with Maria and our Brenham kitchen team.',
        },
        {
          storeId: storeMap['8594'].id,
          date: new Date('2026-10-28T09:30:00Z'),
          reviewerName: 'Kerry T.',
          stars: 2,
          serviceScore: 2,
          foodScore: 3,
          text: 'Waited 22 minutes for coffee and hash browns during Sunday morning rush at the Flying J location.',
          themeTags: ['Slow Service', 'Cold Food'],
          responseStatus: 'ESCALATED',
          responseText: 'We apologize for the wait during Sunday rush—our GM Angela has added a dedicated weekend expediter.',
        },
        {
          storeId: storeMap['7631'].id,
          date: new Date('2026-10-30T23:15:00Z'),
          reviewerName: 'AggieDad2026',
          stars: 5,
          serviceScore: 5,
          foodScore: 5,
          text: 'Post-remodel relaunch at College Station looks incredible. Late night Burger Den order was hot and accurate.',
          themeTags: ['To-Go Accuracy', 'Cleanliness'],
          responseStatus: 'RESPONDED',
          responseText: 'Gig \'em! Thanks for visiting our newly remodeled College Station Denny\'s!',
        },
        {
          storeId: storeMap['8615'].id,
          date: new Date('2026-10-26T19:00:00Z'),
          reviewerName: 'Patricia H.',
          stars: 3,
          serviceScore: 4,
          foodScore: 2,
          text: 'DoorDash order was missing side of bacon, though the server on the phone helped resolve it quickly.',
          themeTags: ['To-Go Accuracy'],
          responseStatus: 'PENDING',
        },
      ],
    });
  }

  // 14d. Steritech Brand Protection / RRA Audits & GM Action Plan Tasks (FR-5.05 & FR-5.06)
  const existingAudits = await prisma.storeAudit.count();
  if (existingAudits === 0) {
    const tulsaAudit = await prisma.storeAudit.create({
      data: {
        storeId: storeMap['8594'].id,
        auditType: 'Steritech Brand Protection & RRA',
        auditDate: new Date('2026-10-22T12:00:00Z'),
        score: 86.0,
        criticalCount: 1,
        auditorName: 'Steritech Specialist R. Vance',
        status: 'OPEN_FINDINGS',
      },
    });

    await prisma.auditFinding.createMany({
      data: [
        {
          auditId: tulsaAudit.id,
          priority: 'FIRST',
          repeatFinding: true,
          findingText: 'Walk-in cooler prep line reach-in gasket torn; ambient temp 43°F on top rail during rush.',
          correctiveAction: 'Replace magnetic door gasket and recalibrate cold-rail thermostat to 36°F.',
          ownerName: 'Angela Davis (GM/MUM #8594)',
          dueOn: new Date('2026-11-12T17:00:00Z'),
          photoFileName: 'tulsa_cooler_gasket_oct2026.jpg',
          status: 'OPEN',
        },
        {
          auditId: tulsaAudit.id,
          priority: 'SECOND',
          repeatFinding: false,
          findingText: 'Sanitizer bucket test strips expired in dish area.',
          correctiveAction: 'Replaced with new Ecolab Quat test strip roll and logged daily shift check.',
          ownerName: 'Angela Davis (GM/MUM #8594)',
          dueOn: new Date('2026-10-25T17:00:00Z'),
          closedOn: new Date('2026-10-24T15:00:00Z'),
          status: 'CLOSED',
        },
      ],
    });

    await prisma.storeAudit.create({
      data: {
        storeId: storeMap['7916'].id,
        auditType: 'Steritech Brand Protection & Health Dept',
        auditDate: new Date('2026-10-18T12:00:00Z'),
        score: 94.2,
        criticalCount: 0,
        auditorName: 'Washington County Health / Steritech',
        status: 'PASSED',
      },
    });

    // Seed Director of Operations Action Plans (FR-5.06)
    await prisma.actionPlanTask.createMany({
      data: [
        {
          storeId: storeMap['8594'].id,
          sourceType: 'AUDIT_CRITICAL',
          sourceRef: 'Steritech RRA First-Priority Finding #8594',
          title: 'Replace Tulsa Cold-Rail Gasket & Verify <38°F Log for 7 Days',
          description: 'Repeat First-Priority finding on prep line cold rail. Install OEM gasket and upload photo proof.',
          assignedGm: 'Angela Davis',
          dueOn: new Date('2026-11-12T17:00:00Z'),
          status: 'IN_PROGRESS',
        },
        {
          storeId: storeMap['8594'].id,
          sourceType: 'REVIEW_THEME',
          sourceRef: 'Google Review Theme: Slow Weekend Breakfast Service',
          title: 'Reduce Tulsa Win-the-Weekend Ticket Time from 12.6m to <= 11.0m',
          description: 'Cross-train 2 BOH cooks on egg/grill split station for Sunday 8am-1pm peak.',
          assignedGm: 'Angela Davis',
          dueOn: new Date('2026-11-15T17:00:00Z'),
          status: 'OPEN',
        },
        {
          storeId: storeMap['8615'].id,
          sourceType: 'REVIEW_THEME',
          sourceRef: '3PD To-Go Accuracy Check',
          title: 'Enforce Dual-Initial Expo Bagging Sticker on DoorDash & Burger Den Orders',
          description: 'Eliminate missing side item error charges at Brookshire #8615.',
          assignedGm: 'Carlos Mendez',
          dueOn: new Date('2026-11-10T17:00:00Z'),
          status: 'OPEN',
        },
      ],
    });
  }

  // 14e. Equipment Register & Work Orders (FR-5.07 & FR-5.08 — seeded from #7631, #9318 & #7916)
  const existingEquip = await prisma.equipment.count();
  if (existingEquip === 0) {
    const eq7631 = await prisma.equipment.create({
      data: {
        storeId: storeMap['7631'].id,
        unitName: 'Blodgett Double Deck Convection Oven (30-Month Warranty)',
        maker: 'Blodgett',
        modelNo: 'DFG-100-XCEL',
        serialNo: 'BLG-7631-2025-884',
        cost: 14850.0,
        purchasedOn: new Date('2025-05-10T00:00:00Z'),
        invoiceNo: 'FFE-7631-9012',
        vendor: 'TriMark Foodcraft',
        warrantyEndOn: new Date('2027-11-10T00:00:00Z'), // 30 months from install (FR-5.07)
        status: 'OPERATIONAL',
      },
    });

    const eq7916 = await prisma.equipment.create({
      data: {
        storeId: storeMap['7916'].id,
        unitName: 'Walk-In Freezer Condensing Unit & Evaporator Coil',
        maker: 'Heatcraft / Copeland',
        modelNo: 'PRO3-0350L6',
        serialNo: 'HC-7916-4410',
        cost: 9600.0,
        purchasedOn: new Date('2024-06-15T00:00:00Z'),
        invoiceNo: 'HVAC-7916-2024',
        vendor: 'Brazos Valley Commercial Refrigeration',
        warrantyEndOn: new Date('2026-12-15T00:00:00Z'),
        status: 'UNDER_WARRANTY_CLAIM',
      },
    });

    await prisma.equipment.create({
      data: {
        storeId: storeMap['9318'].id,
        unitName: 'Pitco Solstice Supreme Twin Gas Fryer Battery',
        maker: 'Pitco',
        modelNo: 'SSH55-2FD',
        serialNo: 'PIT-9318-7731',
        cost: 11200.0,
        purchasedOn: new Date('2025-02-01T00:00:00Z'),
        invoiceNo: 'FFE-9318-1140',
        vendor: 'Hoshizaki / Gulf Coast Equipment',
        warrantyEndOn: new Date('2027-08-01T00:00:00Z'),
        status: 'OPERATIONAL',
      },
    });

    await prisma.workOrder.create({
      data: {
        storeId: storeMap['7916'].id,
        equipmentId: eq7916.id,
        issueDescription: 'High-pressure trip on walk-in freezer compressor during 101°F ambient afternoon; condenser fan motor replaced.',
        vendorDispatched: 'Brazos Valley Commercial Refrigeration',
        cost: 485.0,
        downtimeHours: 4.5,
        photoFileName: 'brenham_freezer_fan_repair.jpg',
        linkedInvoiceNo: 'BVCR-88210',
        status: 'COMPLETED',
      },
    });
  }

  // 14f. Insurance Policies (McGriff, Equipment Breakdown priority, CAH TX Workers' Comp — FR-5.18 & FR-5.09)
  const existingPolicies = await prisma.insurancePolicy.count();
  if (existingPolicies === 0) {
    const polTulsa = await prisma.insurancePolicy.create({
      data: {
        entityId: entityMap['R4Z'].id,
        carrier: 'Travelers Property Casualty',
        broker: 'McGriff Insurance Services',
        policyNo: 'MCG-R4Z-8594-2026',
        coverageType: 'Commercial Property, Equipment Breakdown (Priority) & Food Spoilage',
        limitAmount: 2500000.0,
        deductible: 2500.0,
        annualPremium: 24800.0,
        renewsOn: new Date('2026-12-18T00:00:00Z'), // Triggers 60-day renewal alert!
        notes: 'FR-5.18: Tulsa #8594 bound with McGriff; includes priority Equipment Breakdown & Utility Interruption Spoilage endorsement.',
      },
    });

    const polBrenham = await prisma.insurancePolicy.create({
      data: {
        entityId: entityMap['0N3'].id,
        carrier: 'The Hartford Commercial',
        broker: 'McGriff Insurance Services',
        policyNo: 'MCG-0N3-7916-2026',
        coverageType: 'Building & Real Estate Property + Equipment Breakdown + Business Income',
        limitAmount: 3200000.0,
        deductible: 2500.0,
        annualPremium: 28400.0,
        renewsOn: new Date('2027-03-15T00:00:00Z'),
        notes: 'Owned real estate + remodeled kitchen coverage for #7916 Brenham.',
      },
    });

    await prisma.insurancePolicy.create({
      data: {
        entityId: entityMap['0N4'].id,
        carrier: 'Texas Mutual Insurance Company',
        broker: 'McGriff Insurance Services',
        policyNo: 'TXM-WC-0N4-2026',
        coverageType: 'Texas Workers\' Compensation Master Policy (CAH Investments Inc)',
        limitAmount: 1000000.0,
        deductible: 1000.0,
        annualPremium: 16900.0,
        renewsOn: new Date('2027-01-01T00:00:00Z'),
        notes: 'FR-5.18: CAH Investments Inc carries Texas Workers\' Compensation coverage.',
      },
    });

    // Seed Insurance Claim (FR-5.09) linked to Brenham spoilage/equipment breakdown
    await prisma.insuranceClaim.create({
      data: {
        storeId: storeMap['7916'].id,
        policyId: polBrenham.id,
        incidentDate: new Date('2026-08-14T00:00:00Z'),
        title: 'Brenham #7916 Walk-In Freezer Equipment Breakdown & Spoilage Claim',
        equipmentAffected: 'Heatcraft Walk-In Freezer Compressor & Condenser',
        spoilageSummary: 'Linked to Phase 2 Waste Log: 14.5 cases frozen meats, bakery biscuits & cheesecake ($3,420.00 food spoilage + compressor repair).',
        lostSalesDays: 0.5,
        insurer: 'The Hartford (via McGriff)',
        adjusterName: 'Marcus Vance, AIC',
        deductible: 2500.0,
        amountClaimed: 8940.0,
        amountRecovered: 6440.0,
        status: 'SETTLED_PAID',
      },
    });
  }

  // 14g. Approved Vendor Directory with Cross-Store Price Comparison (NuCO2 case #8105719 — FR-5.10)
  const existingApprovedVendors = await prisma.approvedVendor.count();
  if (existingApprovedVendors === 0) {
    await prisma.approvedVendor.createMany({
      data: [
        {
          vendorName: 'NuCO2 LLC (Beverage Bulk CO2 — Case #8105719)',
          category: 'CO2 & Beverage Gas',
          accountNo: 'NUCO2-CASE-8105719',
          contactInfo: '800-472-2855 / National Accounts Escalation #8105719',
          contractEndOn: new Date('2027-06-30T00:00:00Z'),
          storePricing: {
            '#7916 Brenham': '$142.00/mo',
            '#8615 Brookshire': '$148.50/mo',
            '#7631 College Station': '$139.00/mo',
            '#8594 Tulsa': '$168.00/mo (Price Variance Flagged!)',
            '#9318 Lake Charles': '$155.00/mo',
          },
        },
        {
          vendorName: 'Ecolab Inc (Institutional Dishmachine & Quat Sanitation)',
          category: 'Sanitation & Chemicals',
          accountNo: 'ECO-DFO-44910',
          contactInfo: '800-352-5326 / Territory Rep J. Morales',
          contractEndOn: new Date('2027-12-31T00:00:00Z'),
          storePricing: {
            '#7916 Brenham': '$385.00/mo',
            '#8615 Brookshire': '$385.00/mo',
            '#7631 College Station': '$410.00/mo',
            '#8594 Tulsa': '$395.00/mo',
            '#9318 Lake Charles': '$390.00/mo',
          },
        },
        {
          vendorName: 'Solink Cloud Video Security & POS Loss Prevention',
          category: 'Video Security & POS Analytics',
          accountNo: 'SLK-LONESTAR-05',
          contactInfo: 'support@solink.com / Account Exec R. Patel',
          contractEndOn: new Date('2027-09-01T00:00:00Z'),
          storePricing: {
            '#7916 Brenham': '$225.00/mo',
            '#8615 Brookshire': '$225.00/mo',
            '#7631 College Station': '$225.00/mo',
            '#8594 Tulsa': '$225.00/mo',
            '#9318 Lake Charles': '$225.00/mo',
          },
        },
      ],
    });
  }

  // 14h. Permits & Licenses (FR-5.11), Store Leases (Pilot/Flying J & Detering Woodridge — FR-5.17) & Vault (FR-5.12)
  const existingPermits = await prisma.permitLicense.count();
  if (existingPermits === 0) {
    await prisma.permitLicense.createMany({
      data: [
        {
          storeId: storeMap['7916'].id,
          permitType: 'Health Department Food Establishment Permit',
          licenseNo: 'WA-HLTH-2026-7916',
          holderName: 'HRSA LLC / Carlos Mendez CFM',
          issuedBy: 'Washington County Environmental Health',
          expiresOn: new Date('2026-11-28T00:00:00Z'), // Expires within 30 days -> Alert!
          fileName: 'brenham_health_permit_2026.pdf',
        },
        {
          storeId: storeMap['8594'].id,
          permitType: 'Oklahoma Sales Tax & Mixed Beverage / Health Permit',
          licenseNo: 'OK-TAX-8594-R4Z',
          holderName: 'Buckwise Tulsa LLC',
          issuedBy: 'Oklahoma Tax Commission / Tulsa Health Dept',
          expiresOn: new Date('2026-12-20T00:00:00Z'), // Expires within 60 days -> Alert!
          fileName: 'tulsa_ok_permits_2026.pdf',
        },
        {
          storeId: storeMap['9318'].id,
          permitType: 'Calcasieu Parish Fire & Life Safety Inspection',
          licenseNo: 'LA-FIRE-9318-2026',
          holderName: 'HNMM Investments LLC / Renee Boudreaux',
          issuedBy: 'Lake Charles Fire Marshal',
          expiresOn: new Date('2027-05-15T00:00:00Z'),
          fileName: 'lake_charles_fire_cert.pdf',
        },
      ],
    });

    await prisma.storeLease.createMany({
      data: [
        {
          storeId: storeMap['8594'].id,
          landlord: 'Pilot Travel Centers LLC / Flying J',
          tenantEntityName: 'Buckwise Tulsa LLC (R4Z)',
          startOn: new Date('2022-06-01T00:00:00Z'),
          endOn: new Date('2032-05-31T00:00:00Z'),
          renewalOptions: 'Two (2) successive 5-year renewal options',
          baseRentMonthly: 8500.0,
          pctRentRule: '6.0% of gross sales over natural breakpoint (billed via DFO/Pilot statement)',
          assignmentStatus: 'ASSIGNED_EXECUTED',
          consentDocName: 'Pilot_FlyingJ_Tulsa_8594_Lease_Assignment_Executed.pdf',
          keyDateReminder: 'Next 5-Year Option Notice Due: 11/30/2031 (180 days prior)',
        },
        {
          storeId: storeMap['8615'].id,
          landlord: 'Detering Woodridge Ltd',
          tenantEntityName: 'CAH Investments Inc (0N4)',
          startOn: new Date('2019-09-01T00:00:00Z'),
          endOn: new Date('2029-08-31T00:00:00Z'),
          renewalOptions: 'Two (2) 5-year options at CPI adjustment',
          baseRentMonthly: 7400.0,
          pctRentRule: '5.0% over $1.65M annual sales',
          assignmentStatus: 'ASSIGNED_EXECUTED',
          consentDocName: 'Detering_Woodridge_Brookshire_8615_Lease.pdf',
          keyDateReminder: 'Roof & HVAC CAM Reconciliation: Every March 31',
        },
        {
          storeId: storeMap['7916'].id,
          landlord: 'HRSA LLC (Owned Real Estate)',
          tenantEntityName: 'HRSA LLC (0N3)',
          startOn: new Date('2018-04-15T00:00:00Z'),
          endOn: new Date('2038-04-15T00:00:00Z'),
          renewalOptions: 'Fee-Simple Owned Real Estate (Internal Inter-Company Lease)',
          baseRentMonthly: 9200.0,
          pctRentRule: 'N/A — Owned Property',
          assignmentStatus: 'OWNED_REAL_ESTATE',
          consentDocName: 'Brenham_7916_Warranty_Deed_HRSA.pdf',
          keyDateReminder: 'Washington County Property Tax Due: Jan 31 annually',
        },
      ],
    });

    await prisma.vaultDocument.createMany({
      data: [
        {
          entityId: entityMap['R4Z'].id,
          storeNo: '8594',
          docType: 'LEASE_ASSIGNMENT',
          title: 'Pilot / Flying J Lease Assignment & Landlord Consent (#8594 Tulsa)',
          fileName: 'Pilot_FlyingJ_Tulsa_8594_Lease_Assignment_Executed.pdf',
          tags: ['Lease', 'Pilot Flying J', 'Tulsa #8594', 'Lender Package'],
        },
        {
          entityId: entityMap['JW1'].id,
          storeNo: '7631',
          docType: 'FRANCHISE_AGREEMENT_FDD',
          title: 'DFO LLC Franchise Agreement & Remodel Addendum (#7631 College Station)',
          fileName: 'DFO_Franchise_Agreement_7631_Buckwise.pdf',
          tags: ['Franchise Agreement', 'DFO', 'College Station #7631'],
        },
        {
          entityId: entityMap['0N3'].id,
          storeNo: '7916',
          docType: 'TAX_RETURN_1120S',
          title: 'HRSA LLC Form 1120-S & Lender Financial Package (Ascentium / Simmons / PNC)',
          fileName: 'HRSA_LLC_1120S_Lender_Package.pdf',
          tags: ['1120-S', 'Lender Package', 'HRSA LLC'],
        },
      ],
    });
  }

  // 14i. Marketing Campaigns (College Station 4-Week Relaunch & Brenham Google Ads — FR-5.19) & Menu Pricing (FR-5.13)
  const existingCampaigns = await prisma.marketingCampaign.count();
  if (existingCampaigns === 0) {
    await prisma.marketingCampaign.createMany({
      data: [
        {
          storeId: storeMap['7631'].id,
          name: 'College Station #7631 — 4-Week Post-Remodel Relaunch Sequence',
          channel: 'Multi-Channel (Google Business, TAMU Campus Social, LED Sign, Local Radio)',
          launchPhase: 'Week 1: Soft Relaunch & Staff Rally -> Week 2: Grand Re-Opening Banner -> Week 3: Aggie Night BOGO Slam -> Week 4: Loyalty Retention',
          startsOn: new Date('2026-10-08T00:00:00Z'),
          endsOn: new Date('2026-11-05T00:00:00Z'),
          budget: 6500.0,
          spendToDate: 5840.0,
          googleAdsClicks: 4280,
          salesLiftPct: 14.8,
          guestLiftPct: 11.2,
          agencyContact: 'Lone Star Digital Marketing / TAMU Student Media',
          status: 'ACTIVE',
        },
        {
          storeId: storeMap['7916'].id,
          name: 'Brenham #7916 — Hwy 290 / Hwy 36 Google Ads Local Search Campaign',
          channel: 'Google Ads Search & Maps ("Breakfast Near Me" / "Family Diner Brenham")',
          launchPhase: 'Ongoing High-Intent Corridor Targeting',
          startsOn: new Date('2026-09-01T00:00:00Z'),
          endsOn: new Date('2026-12-31T00:00:00Z'),
          budget: 2400.0,
          spendToDate: 1580.0,
          googleAdsClicks: 3190,
          salesLiftPct: 6.4,
          guestLiftPct: 4.9,
          agencyContact: 'Google Ads Direct / Shahzad Owner Desk',
          status: 'ACTIVE',
        },
      ],
    });

    await prisma.menuPriceItem.createMany({
      data: [
        { storeId: storeMap['7916'].id, plu: 'PLU-1010', itemName: 'Original Grand Slam', category: 'Slams', previousPrice: 10.99, newPrice: 11.59, recommendedPrice: 11.59 },
        { storeId: storeMap['7916'].id, plu: 'PLU-1024', itemName: 'Lumberjack Slam', category: 'Slams', previousPrice: 14.29, newPrice: 14.99, recommendedPrice: 14.99 },
        { storeId: storeMap['7916'].id, plu: 'PLU-2045', itemName: 'Double Cheeseburger (Denny\'s / Burger Den)', category: 'Burgers', previousPrice: 13.49, newPrice: 13.99, recommendedPrice: 14.29 },
        { storeId: storeMap['7916'].id, plu: 'PLU-3088', itemName: 'Brisket & Cheddar Melt (MeltDown)', category: 'Melts', previousPrice: 13.99, newPrice: 14.49, recommendedPrice: 14.49 },
      ],
    });
  }

  // 14j. Acquisition Pipeline & New-Store Onboarding Template (Orange TX & South Main TX — FR-5.20 & FR-5.15)
  const existingAcq = await prisma.acquisitionTarget.count();
  if (existingAcq === 0) {
    await prisma.acquisitionTarget.createMany({
      data: [
        {
          targetName: 'Denny\'s Orange, TX (I-10 Border Corridor Acquisition)',
          city: 'Orange',
          state: 'TX',
          sellerName: 'Sabine River Hospitality Group',
          status: 'DUE_DILIGENCE',
          ttmSales: 1685000.0,
          ttmStoreEbitda: 242000.0,
          proposedPurchasePrice: 780000.0,
          loiTerms: '$780K Asset Purchase + Inventory at Cost; contingent on DFO franchise assignment and 10-year lease extension.',
          remodelObligations: 'Heritage 2.0 exterior paint & booth re-upholstery required within 18 months of closing ($95K est.).',
          leaseSummary: 'Base rent $7,800/mo + 5% percentage rent; two 5-year renewal options.',
          dueDiligenceChecklist: [
            { item: '3-Year Seller P&Ls & TTM DSR Sales by Destination', received: true },
            { item: 'Current Lease & Landlord Assignment Consent Terms', received: true },
            { item: 'DFO Remodel Scope & Property Improvement Plan (PIP)', received: true },
            { item: 'Kitchen Equipment Walk-Through & HVAC Inspection', received: false },
            { item: 'FR-5.15 Onboarding: Entity Setup, ADP Co Code, McLane Cust #, 3PD Owner Transfer', received: false },
          ],
        },
        {
          targetName: 'Denny\'s South Main (Houston Medical Center / Loop Corridor)',
          city: 'Houston (South Main)',
          state: 'TX',
          sellerName: 'Metro Diner Holdings LLC',
          status: 'LOI_SIGNED',
          ttmSales: 2140000.0,
          ttmStoreEbitda: 318000.0,
          proposedPurchasePrice: 1050000.0,
          loiTerms: '$1.05M Asset Purchase financed via Ascentium / Simmons Bank lender package; 60-day diligence period.',
          remodelObligations: 'Completed full dining room remodel in 2024; kitchen hood & Ansul upgrade only ($18K est.).',
          leaseSummary: 'Ground lease $9,500/mo; 12 years remaining plus two 5-year options.',
          dueDiligenceChecklist: [
            { item: '3-Year Seller P&Ls & TTM DSR Sales by Destination', received: true },
            { item: 'Current Lease & Landlord Assignment Consent Terms', received: true },
            { item: 'DFO Remodel Scope & Property Improvement Plan (PIP)', received: false },
            { item: 'Kitchen Equipment Walk-Through & HVAC Inspection', received: true },
            { item: 'FR-5.15 Onboarding: Entity Setup, ADP Co Code, McLane Cust #, 3PD Owner Transfer', received: false },
          ],
        },
      ],
    });
  }

  await seedPlatform(prisma);

  console.log('Seed completed successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

