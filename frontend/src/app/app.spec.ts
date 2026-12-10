import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { appConfig } from './app.config';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: appConfig.providers,
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('renders the sign-in form with PrimeNG controls', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelector('p-card.p-card form')).not.toBeNull();
    expect(page.querySelector('input[type="email"]')?.classList.contains('p-inputtext')).toBe(true);
    expect(page.querySelector('p-iconfield .pi-envelope[aria-hidden="true"]')).not.toBeNull();
    expect(page.querySelector('p-iconfield .pi-lock[aria-hidden="true"]')).not.toBeNull();
    expect(page.querySelector('button[type="submit"]')?.classList.contains('p-button')).toBe(true);
    expect(
      page.querySelector('button[type="submit"] .pi-sign-in[aria-hidden="true"]'),
    ).not.toBeNull();
    expect(page.querySelector('button[type="submit"]')?.classList).not.toContain(
      'p-button-icon-only',
    );
  });

  it('renders the portal navigation and grouped catalogue with PrimeNG containers', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.componentInstance.actor.set({
      id: 'qa',
      name: 'QA',
      email: 'qa@example.test',
      role: 'consultant',
    });
    fixture.componentInstance.groups.set([
      {
        type: 'guide',
        standards: [
          {
            id: 'test',
            type: 'guide',
            code: '29110-5-1-2',
            title: 'Perfil Básico',
            edition: '2011',
            access_type: 'paid',
            official_url: 'https://www.iso.org/standard/51153.html',
          },
        ],
      },
    ]);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelector('p-toolbar.p-toolbar')).not.toBeNull();
    expect(page.querySelector('p-chip .p-chip-label')?.textContent).toContain('QA');
    expect(page.querySelector('.catalog-layout')).not.toBeNull();
    expect(page.querySelector('p-card.catalog-group p-table table tbody')?.textContent).toContain(
      'Perfil Básico',
    );
  });

  it('offers the tour relaunch button and tour anchors to a signed-in consultant', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.componentInstance.actor.set({
      id: 'qa',
      name: 'QA',
      email: 'qa@example.test',
      role: 'consultant',
    });
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const relaunch = page.querySelector<HTMLButtonElement>('[data-tour="tour-relaunch"]');
    expect(relaunch?.textContent).toContain('Ver recorrido');
    expect(relaunch?.getAttribute('type')).toBe('button');
    expect(page.querySelector('[data-tour="nav-library"]')).not.toBeNull();
    expect(page.querySelector('[data-tour="catalog-search"]')).not.toBeNull();
    expect(page.querySelector('[data-tour="nav-users"]')).toBeNull();
    expect(page.querySelector('[data-tour="nav-evaluations"]')).toBeNull();
  });

  it('does not offer the tour before signing in', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-tour="tour-relaunch"]'),
    ).toBeNull();
  });

  it('should render title', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('ISO/IEC 29110');
    expect(compiled.querySelector('form button')?.textContent).toContain('Iniciar sesión');
  });
});
