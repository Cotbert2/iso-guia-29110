import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './fixtures';
import type { Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';

const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

const failures: unknown[] = [];

async function expectNoBlockingViolations(page: Page, name: string) {
  // Overlays fade in; axe reads the blended colors, so wait for every animation to finish.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getTiming().iterations !== Infinity)
        .map(({ finished }) => finished.catch(() => undefined)),
    ),
  );
  const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze();
  const blocking = violations
    .filter(({ impact }) => impact === 'critical' || impact === 'serious')
    .map(({ id, impact, nodes }) => ({
      page: name,
      id,
      impact,
      targets: nodes.map(({ target }) => target.join(' ')),
    }));
  failures.push(...blocking);
}

test('RNF-07: no critical or serious accessibility violations on the main pages', async ({
  page,
  request,
}) => {
  const adminPassword = process.env['ISO_ADMIN_PASSWORD'];
  if (!adminPassword) throw new Error('Run this suite against a seeded test database.');
  const session = await request.post('/api/session', {
    data: {
      email: process.env['ISO_ADMIN_EMAIL'] ?? 'admin@example.test',
      password: adminPassword,
    },
  });
  const { token } = await session.json();
  const email = `${randomUUID()}@example.test`;
  const password = randomUUID();
  expect(
    (
      await request.post('/api/users', {
        headers: { Authorization: `Bearer ${token}` },
        data: { name: 'Evaluador de accesibilidad', email, password, role: 'evaluator' },
      })
    ).ok(),
  ).toBeTruthy();
  const evaluator = await request.post('/api/session', { data: { email, password } });
  expect(
    (
      await request.post('/api/subjects', {
        headers: { Authorization: `Bearer ${(await evaluator.json()).token}` },
        data: {
          name: `Equipo ${randomUUID()}`,
          teamSize: 4,
          type: 'organization',
          targetProfile: 'Básico',
        },
      })
    ).ok(),
  ).toBeTruthy();

  await page.goto('/');
  await page.getByLabel('Correo electrónico').waitFor();
  await expectNoBlockingViolations(page, 'login');
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page.getByRole('heading', { name: 'Evaluaciones' })).toBeVisible();

  await page.getByRole('link', { name: 'Biblioteca', exact: true }).click();
  await expect(page.getByRole('button', { name: /29110-5-1-2/ })).toBeVisible();
  await expectNoBlockingViolations(page, 'biblioteca');
  await page.getByRole('button', { name: 'Mapa de normas relacionadas' }).first().click();
  await expectNoBlockingViolations(page, 'biblioteca con mapa abierto');

  await page.locator('button.catalog-entry', { hasText: '29110-5-1-2' }).click();
  const sheet = page.getByRole('dialog', { name: 'Guía del Perfil Básico' });
  await expect(sheet).toBeVisible();
  await expectNoBlockingViolations(page, 'ficha');
  await sheet.getByRole('button', { name: /^(Evaluar esta norma|Continuar evaluación)$/ }).click();
  await expect(page.locator('.checklist-table tbody tr').first()).toBeVisible();
  await expectNoBlockingViolations(page, 'lista de verificacion');

  for (const filter of ['Filtrar por proceso', 'Filtrar por respuesta']) {
    await page.getByRole('combobox', { name: filter }).focus();
    // Aura's resting box-shadow is always set, so only an outline counts as a focus indicator.
    const hasOutline = await page.getByRole('combobox', { name: filter }).evaluate((element) =>
      [element, element.closest('p-select')].some((node) => {
        const styles = node ? getComputedStyle(node) : null;
        return !!styles && styles.outlineStyle !== 'none' && parseFloat(styles.outlineWidth) > 0;
      }),
    );
    expect(hasOutline, `${filter} shows a focus outline`).toBe(true);
  }

  await page.getByRole('tab', { name: 'Resumen y brechas' }).click();
  await expect(page.getByRole('img', { name: 'Cumplimiento por proceso' })).toBeVisible();
  await expectNoBlockingViolations(page, 'tablero');
  await page.getByRole('tab', { name: 'Reportes' }).click();
  await expect(page.getByRole('button', { name: 'Descargar reporte' })).toBeVisible();
  await expectNoBlockingViolations(page, 'reportes');
  await page.getByRole('link', { name: 'Volver a evaluaciones' }).click();
  await expect(page.getByRole('heading', { name: 'Evaluaciones' })).toBeVisible();
  await expectNoBlockingViolations(page, 'evaluaciones');
  expect(failures).toEqual([]);
});
