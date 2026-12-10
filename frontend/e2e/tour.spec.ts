import { randomUUID } from 'node:crypto';
import { expect, test } from './fixtures';
import type { APIRequestContext, Page } from '@playwright/test';

test.use({ tourSeen: false });

const adminEmail = () => process.env['ISO_ADMIN_EMAIL'] ?? 'admin@example.test';

async function adminToken(request: APIRequestContext) {
  const password = process.env['ISO_ADMIN_PASSWORD'];
  if (!password) throw new Error('Run this suite against a seeded test database.');
  const session = await request.post('/api/session', { data: { email: adminEmail(), password } });
  expect(session.ok()).toBeTruthy();
  return (await session.json()).token as string;
}

async function createUser(request: APIRequestContext, role: 'evaluator' | 'consultant') {
  const token = await adminToken(request);
  const email = `${randomUUID()}@example.test`;
  const password = randomUUID();
  const created = await request.post('/api/users', {
    headers: { Authorization: `Bearer ${token}` },
    data: { name: `Tour ${role}`, email, password, role },
  });
  expect(created.status()).toBe(201);
  return { email, password };
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/');
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
}

const popover = (page: Page) => page.locator('.driver-popover');
const tourDialog = (page: Page) => page.getByRole('dialog', { name: 'Bienvenido al portal' });

async function walkThrough(page: Page) {
  const titles: string[] = [];
  for (let guard = 0; guard < 20; guard++) {
    titles.push((await popover(page).locator('.driver-popover-title').innerText()).trim());
    const done = popover(page).getByRole('button', { name: 'Finalizar' });
    if (await done.isVisible()) {
      await done.click();
      break;
    }
    await popover(page).getByRole('button', { name: 'Siguiente' }).click();
  }
  return titles;
}

test('first visit shows the tour once, Escape closes it and the relaunch button reopens it', async ({
  page,
  request,
}) => {
  const { email, password } = await createUser(request, 'evaluator');
  await signIn(page, email, password);
  await expect(page.getByRole('heading', { name: 'Evaluaciones' })).toBeVisible();

  const dialog = tourDialog(page);
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  await expect(dialog.getByRole('button', { name: 'Omitir recorrido' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Cerrar recorrido' })).toBeVisible();
  expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);

  await page.keyboard.press('Escape');
  await expect(popover(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ver recorrido' })).toBeFocused();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Evaluaciones' })).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(popover(page)).toHaveCount(0);

  await page.getByRole('button', { name: 'Ver recorrido' }).click();
  await expect(tourDialog(page)).toBeVisible();
  await page.getByRole('button', { name: 'Omitir recorrido' }).click();
  await expect(popover(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ver recorrido' })).toBeFocused();
});

test('the tour is navigable with the keyboard and keeps focus inside', async ({
  page,
  request,
}) => {
  const { email, password } = await createUser(request, 'evaluator');
  await signIn(page, email, password);
  await expect(tourDialog(page)).toBeVisible();
  const dialog = popover(page);

  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByText('Paso 2 de')).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(dialog.getByText('Paso 1 de')).toBeVisible();

  for (let press = 0; press < 8; press++) {
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  }
  for (let press = 0; press < 8; press++) {
    await page.keyboard.press('Shift+Tab');
    expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  }

  await dialog.getByRole('button', { name: 'Siguiente' }).focus();
  await page.keyboard.press('Enter');
  await expect(dialog.getByText('Paso 2 de')).toBeVisible();
});

test('two users sharing a browser each see the tour once', async ({ page, request }) => {
  const first = await createUser(request, 'consultant');
  const second = await createUser(request, 'consultant');

  await signIn(page, first.email, first.password);
  await expect(tourDialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();

  await signIn(page, second.email, second.password);
  await expect(tourDialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();

  await signIn(page, first.email, first.password);
  await expect(page.getByRole('button', { name: 'Ver recorrido' })).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(popover(page)).toHaveCount(0);
});

test('each role sees its own steps and finishing marks the tour as seen', async ({
  page,
  request,
}) => {
  const consultant = await createUser(request, 'consultant');
  await signIn(page, consultant.email, consultant.password);
  await expect(tourDialog(page)).toBeVisible();
  const consultantSteps = await walkThrough(page);
  expect(consultantSteps).toEqual(
    expect.arrayContaining(['Búsqueda', 'Fichas de normas', 'Mapa de normas relacionadas']),
  );
  expect(consultantSteps).not.toContain('Usuarios');
  expect(consultantSteps).not.toContain('Evaluaciones');
  await expect(popover(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();

  const evaluator = await createUser(request, 'evaluator');
  await signIn(page, evaluator.email, evaluator.password);
  await expect(tourDialog(page)).toBeVisible();
  const evaluatorSteps = await walkThrough(page);
  expect(evaluatorSteps).toEqual(
    expect.arrayContaining([
      'Evaluaciones',
      'Observaciones y evidencias',
      'Resumen y brechas',
      'Reportes',
    ]),
  );
  expect(evaluatorSteps).not.toContain('Usuarios');
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();

  await signIn(page, adminEmail(), process.env['ISO_ADMIN_PASSWORD'] ?? '');
  await expect(tourDialog(page)).toBeVisible();
  const adminSteps = await walkThrough(page);
  expect(adminSteps).toEqual(
    expect.arrayContaining(['Administración del catálogo', 'Usuarios']),
  );
  expect(adminSteps).not.toContain('Evaluaciones');
});
