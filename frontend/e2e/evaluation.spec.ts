import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './fixtures';
import type { Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/');
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page.getByRole('heading', { name: 'Evaluaciones' })).toBeVisible();
  await expect(page).toHaveURL(/\/evaluaciones$/);
}

test('evaluates a checklist, adds evidence, and exports the same result', async ({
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
  expect(session.ok()).toBeTruthy();
  const { token } = await session.json();
  const catalogHeaders = { Authorization: `Bearer ${token}` };
  const catalog = await request.get('/api/catalog', { headers: catalogHeaders });
  expect(catalog.ok()).toBeTruthy();
  const { groups } = await catalog.json();
  const standards = (Object.values(groups).flat() as Array<{ id: string; code: string }>).filter(
    ({ code }) => code.startsWith('29110-'),
  );
  expect(standards).toHaveLength(14);
  for (const standard of standards) {
    const [details, checklist] = await Promise.all([
      request.get(`/api/catalog/${standard.id}`, { headers: catalogHeaders }),
      request.get(`/api/catalog/${standard.id}/checklist`, { headers: catalogHeaders }),
    ]);
    expect(await details.json()).toEqual(
      expect.objectContaining({
        audience: expect.stringMatching(/\S/),
        purpose: expect.stringMatching(/\S/),
        main_content: expect.stringMatching(/\S/),
        profiles: expect.arrayContaining([expect.stringMatching(/\S/)]),
      }),
    );
    expect((await checklist.json()).items).toHaveLength(standard.code === '29110-5-1-2' ? 67 : 5);
  }
  const email = `${randomUUID()}@example.test`;
  const password = randomUUID();
  const created = await request.post('/api/users', {
    headers: { Authorization: `Bearer ${token}` },
    data: { name: 'Evaluador de pruebas', email, password, role: 'evaluator' },
  });
  expect(created.ok()).toBeTruthy();

  await signIn(page, email, password);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Evaluaciones' })).toBeVisible();
  const registration = page.getByRole('dialog', { name: 'Registrar organización o proyecto' });
  const subjectName = `Equipo ${randomUUID()}`;
  await page.getByRole('button', { name: 'Registrar organización o proyecto' }).click();
  await registration.getByLabel('Nombre', { exact: true }).fill(subjectName);
  await registration.getByRole('button', { name: 'Registrar', exact: true }).click();
  await expect(registration).toBeHidden();
  await page.getByRole('link', { name: 'Biblioteca', exact: true }).click();
  const search = page.getByLabel('Buscar normas');
  await search.fill('perfil basico');
  await expect(page.getByRole('button', { name: /29110-5-1-2/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /29110-5-1-1/ })).toBeHidden();
  await search.clear();
  const standardButton = page.getByRole('button', { name: /29110-5-1-2/ });
  await standardButton.scrollIntoViewIfNeeded();
  const cards = page.locator('p-card.catalog-group');
  const cardPositions = () =>
    cards.evaluateAll((elements) =>
      elements.map((element) => element.getBoundingClientRect().toJSON()),
    );
  const initialPositions = await cardPositions();
  const sheetStart = performance.now();
  await standardButton.click();
  const sheet = page.getByRole('dialog', { name: 'Guía del Perfil Básico' });
  await expect(sheet).toBeVisible();
  // RF-04: the sheet links to the official document in a new tab.
  const official = sheet.getByRole('link', { name: 'Consultar documento oficial' });
  await expect(official).toHaveAttribute('href', /^https:\/\/www\.iso\.org\//);
  await expect(official).toHaveAttribute('target', '_blank');
  const sheetMs = Math.round(performance.now() - sheetStart);
  expect(await cardPositions()).toEqual(initialPositions);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  expect(await cardPositions()).toEqual(initialPositions);
  await standardButton.click();
  await expect(sheet).toBeVisible();
  // The evaluation starts on the organization registered above, which is preselected.
  await expect(sheet.getByRole('combobox', { name: 'Organización para evaluar' })).toContainText(
    subjectName,
  );
  await sheet.getByRole('button', { name: 'Evaluar esta norma' }).click();
  await expect(page).toHaveURL(/\/evaluaciones\/[^/]+$/);
  await expect(page.getByRole('combobox', { name: 'Organización o proyecto' })).toBeHidden();
  await page.getByRole('link', { name: 'Volver a evaluaciones' }).click();
  await expect(page.getByRole('link', { name: /Continuar.*29110-5-1-2/ })).toBeVisible();
  await page.getByRole('link', { name: 'Biblioteca', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Guía del Perfil Básico' })).toBeVisible();
  const checklistStart = performance.now();
  // First click from an open standards sheet. The second click is the answer below.
  await sheet.getByRole('button', { name: 'Continuar evaluación' }).click();
  const checklistRows = page.locator('.checklist-table tbody tr');
  const item = checklistRows.filter({ has: page.getByText('GP.1.1', { exact: true }) });
  const partial = item.getByRole('button', { name: 'Cumple parcialmente' });
  await expect(partial).toBeVisible();
  const checklistMs = Math.round(performance.now() - checklistStart);
  expect(sheetMs).toBeLessThan(2000);
  expect(checklistMs).toBeLessThan(2000);
  await test.info().attach('local-load-times', {
    body: JSON.stringify({ sheetMs, checklistMs }),
    contentType: 'application/json',
  });
  console.log(`Local Chromium timings: sheet ${sheetMs} ms; checklist ${checklistMs} ms`);
  await partial.click();
  await expect(page.locator('p-toast').getByRole('alert')).toContainText('Respuesta guardada.');
  const compliance = page.getByText(/^\s*Cumplimiento actual:/);
  await expect(compliance).toHaveText('Cumplimiento actual: 0.75 %');
  const complianceBeforeFilters = (await compliance.textContent())?.replace(/\s+/g, ' ').trim();
  await page.getByRole('tab', { name: 'Resumen y brechas' }).click();
  await expect(page.getByRole('img', { name: 'Cumplimiento por proceso' })).toBeVisible();
  await expect(
    page.getByText('Se necesitan al menos dos evaluaciones con porcentaje'),
  ).toBeVisible();
  await page.getByRole('tab', { name: 'Lista de verificación' }).click();
  await expect(page.getByText('1 de 67 respuestas registradas')).toBeVisible();
  await page.getByRole('button', { name: 'Ir al primer pendiente' }).click();
  await expect(page.getByText('66 ítems coinciden')).toBeVisible();
  await expect(checklistRows.first()).toContainText('GP.1.2');
  await expect(
    checklistRows.first().getByRole('button', { name: 'Cumple', exact: true }),
  ).toBeFocused();
  const responseFilter = page.getByRole('combobox', { name: 'Filtrar por respuesta' });
  await responseFilter.click();
  await page.getByRole('option', { name: 'Cumple parcialmente', exact: true }).click();
  await expect(checklistRows).toHaveCount(1);
  await expect(item).toBeVisible();
  // SC-01: filtering must not change the compliance percentage.
  await expect(compliance).toHaveText(complianceBeforeFilters!);
  await page.getByRole('button', { name: 'Limpiar filtros' }).click();
  await expect(checklistRows).toHaveCount(50);
  // RF-12: the gaps filter lists the partially compliant item.
  await responseFilter.click();
  await page.getByRole('option', { name: 'Brechas', exact: true }).click();
  await expect(checklistRows).toHaveCount(1);
  await expect(item).toBeVisible();
  await page.getByRole('button', { name: 'Limpiar filtros' }).click();
  await expect(checklistRows).toHaveCount(50);
  await expect(compliance).toHaveText(complianceBeforeFilters!);

  await item.getByRole('button', { name: 'Detalles de GP.1.1' }).click();
  const drawer = page.locator('.p-drawer');
  await drawer.getByLabel('Enlace de evidencia').fill('https://example.org/plan');
  await drawer.getByRole('button', { name: 'Adjuntar enlace' }).click();
  await expect(drawer.getByRole('link', { name: 'https://example.org/plan' })).toBeVisible();

  await drawer.locator('p-fileupload input[type=file]').setInputFiles({
    name: 'evidencia.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Evidencia de la prueba'),
  });
  await expect(drawer.getByRole('button', { name: 'evidencia.txt' })).toBeVisible();
  const evidenceDownload = page.waitForEvent('download');
  await drawer.getByRole('button', { name: 'evidencia.txt' }).click();
  expect((await evidenceDownload).suggestedFilename()).toBe('evidencia.txt');

  await drawer.getByRole('button', { name: 'Cerrar detalles' }).click();
  await expect(drawer).toBeHidden();

  const capture = process.env['ISO_SMTP_CAPTURE'];
  if (!capture) throw new Error('Run the suite through e2e/run-local.sh to capture delivery.');
  await page.getByRole('tab', { name: 'Reportes' }).click();
  await page.getByRole('button', { name: 'Elegir destinatarios' }).click();
  await page.locator('p-multiselect').click();
  await page
    .getByRole('option', {
      name: 'Administración · ' + (process.env['ISO_ADMIN_EMAIL'] ?? 'admin@example.test'),
    })
    .click();
  await page.getByRole('option', { name: 'Evaluador de pruebas · ' + email }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Enviar reporte', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: email })).toContainText('Enviado');
  const messages = readFileSync(capture, 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  expect(messages).toHaveLength(2);
  expect(messages.some((message) => message.recipient === `<${email}>`)).toBeTruthy();
  for (const message of messages) expect(message.message).toContain('filename=reporte.pdf');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar reporte' }).click();
  expect((await download).suggestedFilename()).toBe('reporte.pdf');
  const reportFile = await (await download).path();
  if (process.env['ISO_E2E_REPORT']) {
    const { copyFileSync } = await import('node:fs');
    copyFileSync(reportFile, process.env['ISO_E2E_REPORT']);
  }
  await expect(page).toHaveURL(/\/evaluaciones\/[^/]+$/);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Lista de verificación' })).toBeVisible();
  await page.getByRole('link', { name: 'Evaluaciones', exact: true }).click();
  await expect(page).toHaveURL(/\/evaluaciones$/);
  await expect(page.getByRole('heading', { name: 'Lista de verificación' })).toBeHidden();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Lista de verificación' })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await checklistRows.first().scrollIntoViewIfNeeded();
  await expect(item.getByRole('button', { name: 'Detalles de GP.1.1' })).toBeInViewport();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Iniciar sesión' })).toBeVisible();
  await signIn(page, email, password);
  await expect(page.getByRole('combobox', { name: 'Organización o proyecto' })).toHaveText(
    subjectName,
  );
  const firstAssessment = await page
    .getByRole('link', { name: /Continuar.*29110-5-1-2/ })
    .getAttribute('href');
  if (!firstAssessment) throw new Error('Missing evaluation link');
  await page.getByRole('button', { name: 'Nueva evaluación' }).click();
  const newEvaluation = page.getByRole('dialog', { name: 'Nueva evaluación' });
  await newEvaluation.getByRole('combobox', { name: 'Norma' }).click();
  await page.getByRole('option', { name: /29110-5-1-2/ }).click();
  await newEvaluation.getByRole('button', { name: 'Crear evaluación' }).click();
  await expect(page.getByRole('heading', { name: 'Lista de verificación' })).toBeVisible();
  await page.goto(firstAssessment);
  await page.getByRole('tab', { name: 'Resumen y brechas' }).click();
  await expect(page.getByRole('img', { name: 'Cumplimiento por proceso' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Evolución del cumplimiento' })).toBeVisible();
});

test('consultor can browse without managing accounts and its token is revoked at logout', async ({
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
  const { token: adminToken } = await session.json();
  const email = `${randomUUID()}@example.test`;
  const password = randomUUID();
  const user = await request.post('/api/users', {
    headers: { Authorization: `Bearer ${adminToken}` },
    data: { name: 'Consulta de pruebas', email, password, role: 'consultant' },
  });
  expect(user.status()).toBe(201);
  const login = await request.post('/api/session', { data: { email, password } });
  const { token } = await login.json();
  const headers = { Authorization: `Bearer ${token}` };
  expect((await request.get('/api/catalog', { headers })).status()).toBe(200);
  expect((await request.get('/api/users', { headers })).status()).toBe(403);
  expect((await request.post('/api/subjects', { headers, data: {} })).status()).toBe(403);
  expect((await request.delete('/api/session', { headers })).status()).toBe(204);
  expect((await request.get('/api/catalog', { headers })).status()).toBe(401);
});

test('login supports keyboard navigation and automated accessibility checks', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'ISO/IEC 29110' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Correo electrónico')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Contraseña')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Iniciar sesión' })).toBeFocused();
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(result.violations).toEqual([]);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Ayuda' })).toBeFocused();
  await page.keyboard.press('Enter');
  const help = page.getByRole('dialog', { name: 'Grupo 5' });
  await expect(help).toBeVisible();
  await expect(help.getByRole('listitem')).toHaveText([
    'García Galarza Mateo Jarén',
    'José Leiton',
    'Montúfar Alejandro',
    'Leonardo Tipán',
  ]);
  await expect(help.getByRole('link', { name: 'Repositorio en GitHub' })).toHaveAttribute(
    'href',
    'https://github.com/Cotbert2/iso-guia-29110',
  );
  await page.keyboard.press('Escape');
  await expect(help).toBeHidden();
});

test('admin creates and edits a standard in a responsive dialog', async ({ page }) => {
  const password = process.env['ISO_ADMIN_PASSWORD'];
  if (!password) throw new Error('Run this suite against a seeded test database.');
  await page.goto('/');
  await page
    .getByLabel('Correo electrónico')
    .fill(process.env['ISO_ADMIN_EMAIL'] ?? 'admin@example.test');
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  const open = page.getByRole('button', { name: 'Gestionar normas' });
  await expect(page.getByLabel('Enlace oficial')).toBeHidden();
  await page.getByRole('button', { name: 'Crear familia', exact: true }).click();
  const familyDialog = page.getByRole('dialog', { name: 'Crear familia' });
  const familyName = 'Familia de prueba ' + randomUUID().slice(0, 8);
  await familyDialog.getByLabel('Nombre de la familia').fill(familyName);
  await familyDialog.getByRole('button', { name: 'Crear familia' }).click();
  await expect(familyDialog).toBeHidden();
  await open.click();
  const dialog = page.getByRole('dialog', { name: 'Gestionar norma' });
  const family = dialog.getByRole('combobox', { name: 'Familia' });
  await family.click();
  await expect(page.getByRole('option', { name: familyName })).toBeVisible();
  await page.getByRole('option', { name: 'ISO/IEC 29110' }).click();
  await expect(family).toContainText('ISO/IEC 29110');
  const code = 'PRUEBA-' + randomUUID().slice(0, 8);
  await dialog.getByLabel('Código', { exact: true }).fill(code);
  await dialog.getByLabel('Título', { exact: true }).fill('Norma de prueba');
  await dialog.getByLabel('Edición', { exact: true }).fill('2026');
  await dialog.getByLabel('Enlace oficial').fill('https://www.iso.org/standard/51153.html');
  await dialog.getByRole('button', { name: 'Guardar norma' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Norma guardada.')).toBeVisible();
  await expect(page.getByText('Apartados de la norma')).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await open.click();
  const title = dialog.getByLabel('Título', { exact: true });
  await expect(title).toHaveValue('Norma de prueba');
  expect((await dialog.boundingBox())?.width).toBeLessThan(390);
  await title.fill('Norma de prueba actualizada');
  await dialog.getByRole('button', { name: 'Guardar norma' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(code + ' · Norma de prueba actualizada')).toBeVisible();
});

test('admin adds a user from a dialog', async ({ page }) => {
  const password = process.env['ISO_ADMIN_PASSWORD'];
  if (!password) throw new Error('Run this suite against a seeded test database.');
  await page.goto('/');
  await page
    .getByLabel('Correo electrónico')
    .fill(process.env['ISO_ADMIN_EMAIL'] ?? 'admin@example.test');
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.getByRole('link', { name: 'Usuarios', exact: true }).click();
  const open = page.getByRole('button', { name: 'Agregar usuario' });
  const dialog = page.getByRole('dialog', { name: 'Agregar usuario' });
  await expect(dialog).toBeHidden();
  await open.click();
  await dialog.getByLabel('Nombre').fill('Borrador');
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialog).toBeHidden();

  await page.setViewportSize({ width: 390, height: 844 });
  await open.click();
  await expect(dialog.getByLabel('Nombre')).toHaveValue('');
  expect((await dialog.boundingBox())?.width).toBeLessThan(390);
  const email = `${randomUUID()}@example.test`;
  await dialog.getByLabel('Nombre').fill('Usuario de pruebas');
  await dialog.getByLabel('Correo').fill(email);
  await dialog.getByLabel('Contraseña').fill(randomUUID());
  await dialog.getByRole('button', { name: 'Agregar', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('row').filter({ hasText: email })).toContainText('Consultor');
});

test('mail reuses the request and retries confirmed failures without duplicating uncertain deliveries', async ({
  request,
}) => {
  const adminPassword = process.env['ISO_ADMIN_PASSWORD'];
  if (!adminPassword) throw new Error('Run this suite against a seeded test database.');
  const login = async (email: string, password: string) => {
    const response = await request.post('/api/session', { data: { email, password } });
    expect(response.status()).toBe(200);
    return (await response.json()).token as string;
  };
  const admin = await login(process.env['ISO_ADMIN_EMAIL'] ?? 'admin@example.test', adminPassword);
  const password = randomUUID();
  const email = `send-${randomUUID()}@example.test`;
  const addresses = [
    email,
    `retry-${randomUUID()}@example.test`,
    `uncertain-${randomUUID()}@example.test`,
  ];
  const recipients = [];
  for (const address of addresses) {
    const response = await request.post('/api/users', {
      headers: { Authorization: `Bearer ${admin}` },
      data: {
        name: 'Cuenta de prueba',
        email: address,
        password,
        role: address === email ? 'evaluator' : 'consultant',
      },
    });
    expect(response.status()).toBe(201);
    recipients.push(await response.json());
  }

  const token = await login(email, password);
  const headers = { Authorization: `Bearer ${token}` };
  const catalog = await (await request.get('/api/catalog', { headers })).json();
  const standardId = catalog.groups.guide.find(
    (entry: { code: string }) => entry.code === '29110-5-1-2',
  ).id;
  const subject = await request.post('/api/subjects', {
    headers,
    data: {
      name: 'Prueba de entregas',
      type: 'project',
      teamSize: 4,
      targetProfile: 'Básico',
    },
  });
  expect(subject.status()).toBe(201);
  const opened = await request.post(`/api/subjects/${(await subject.json()).id}/assessments`, {
    headers,
    data: { standardId },
  });
  expect(opened.status()).toBe(201);
  const base = `/api/assessments/${(await opened.json()).id}/reports`;
  const data = {
    format: 'PDF',
    requestKey: randomUUID(),
    recipients: [...recipients.map(({ id }) => id), recipients[0].id],
  };
  const create = await request.post(`${base}/send`, { headers, data });
  expect(create.status()).toBe(201);
  const { reportId, deliveries } = await create.json();
  expect(deliveries).toHaveLength(3);
  const replay = await request.post(`${base}/send`, { headers, data });
  expect((await replay.json()).reportId).toBe(reportId);
  const dispatch = `${base}/${reportId}/deliveries`;
  const attempt = await request.post(dispatch, { headers, data: {} });
  expect(attempt.status()).toBe(201);
  const first = await attempt.json();
  const results = (
    rows: Array<{ recipient_email: string; status: string; attempt_count: number }>,
  ) =>
    addresses.map((address) => {
      const row = rows.find((entry) => entry.recipient_email === address);
      return [row?.status, row?.attempt_count];
    });
  expect(results(first)).toEqual([
    ['sent', 1],
    ['failed', 1],
    ['indeterminate', 1],
  ]);
  const retry = await request.post(dispatch, { headers, data: { retry: true } });
  expect(retry.status()).toBe(201);
  expect(results(await retry.json())).toEqual([
    ['sent', 1],
    ['sent', 2],
    ['indeterminate', 1],
  ]);
});

test('RNF-01: a new evaluator saves an answer in fewer than three clicks from the standard sheet', async ({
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
  const headers = { Authorization: `Bearer ${token}` };
  const email = `${randomUUID()}@example.test`;
  const password = randomUUID();
  expect(
    (
      await request.post('/api/users', {
        headers,
        data: { name: 'Evaluador de usabilidad', email, password, role: 'evaluator' },
      })
    ).ok(),
  ).toBeTruthy();
  const evaluator = await request.post('/api/session', { data: { email, password } });
  const evaluatorToken = (await evaluator.json()).token;
  expect(
    (
      await request.post('/api/subjects', {
        headers: { Authorization: `Bearer ${evaluatorToken}` },
        data: {
          name: `Equipo ${randomUUID()}`,
          teamSize: 4,
          type: 'organization',
          targetProfile: 'Básico',
        },
      })
    ).ok(),
  ).toBeTruthy();

  await signIn(page, email, password);
  await page.getByRole('link', { name: 'Biblioteca', exact: true }).click();
  await page.getByRole('button', { name: /29110-5-1-2/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Guía del Perfil Básico' });
  await expect(sheet).toBeVisible();
  // The target organization is shown, already chosen, and can still be changed.
  const target = sheet.getByRole('combobox', { name: 'Organización para evaluar' });
  await expect(target).toBeVisible();
  await expect(target).not.toContainText('Seleccionar');

  await page.evaluate(() => {
    const counter = { clicks: 0 };
    (window as unknown as { __clicks: typeof counter }).__clicks = counter;
    document.addEventListener('click', (event) => event.isTrusted && counter.clicks++, true);
  });
  await sheet.getByRole('button', { name: /^(Evaluar esta norma|Continuar evaluación)$/ }).click();
  await page
    .locator('.checklist-table tbody tr')
    .first()
    .getByRole('button', { name: 'Cumple', exact: true })
    .click();
  await expect(page.locator('p-toast').getByRole('alert')).toContainText('Respuesta guardada.');
  const clicks = await page.evaluate(
    () => (window as unknown as { __clicks: { clicks: number } }).__clicks.clicks,
  );
  expect(clicks).toBeLessThan(3);
});

test('an early click on the sheet continues the existing evaluation instead of creating another', async ({
  page,
  browser,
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
  await request.post('/api/users', {
    headers: { Authorization: `Bearer ${token}` },
    data: { name: 'Evaluador con prisa', email, password, role: 'evaluator' },
  });
  const evaluator = await request.post('/api/session', { data: { email, password } });
  await request.post('/api/subjects', {
    headers: { Authorization: `Bearer ${(await evaluator.json()).token}` },
    data: {
      name: `Equipo ${randomUUID()}`,
      teamSize: 4,
      type: 'organization',
      targetProfile: 'Básico',
    },
  });

  await signIn(page, email, password);
  await page.getByRole('link', { name: 'Biblioteca', exact: true }).click();
  await page.getByRole('button', { name: /29110-5-1-2/ }).click();
  await page.getByRole('button', { name: 'Evaluar esta norma' }).click();
  await expect(page).toHaveURL(/\/evaluaciones\/[^/]+$/);
  const existing = page.url();

  // A second browser has no remembered organization and a slow history request.
  const slow = await browser.newContext({ baseURL: 'http://127.0.0.1:5420' });
  await slow.addInitScript(() => {
    const read = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key: string) {
      return key.startsWith('iso-guia.tour.v1.') ? 'seen' : read.call(this, key);
    };
  });
  const other = await slow.newPage();
  await other.route('**/api/subjects/*/assessments', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await signIn(other, email, password);
  await other.getByRole('link', { name: 'Biblioteca', exact: true }).click();
  await other.getByRole('button', { name: /29110-5-1-2/ }).click();
  await other
    .getByRole('dialog', { name: 'Guía del Perfil Básico' })
    .getByRole('button', { name: /^(Evaluar esta norma|Continuar evaluación)$/ })
    .click();
  await expect(other).toHaveURL(/\/evaluaciones\/[^/]+$/);
  expect(other.url()).toBe(existing);
  await slow.close();
});
