import type { Actor } from './portal';

export type TourStorage = Pick<Storage, 'getItem' | 'setItem'>;

export type TourStep = {
  id: string;
  /** CSS selector of the highlighted element. Steps without it are shown centered. */
  selector?: string;
  title: string;
  description: string;
};

export type TourUser = Pick<Actor, 'id' | 'role'>;

const target = (name: string) => `[data-tour="${name}"]`;

export const tourStorageKey = (userId: string) => `iso-guia.tour.v1.${userId}`;

export function hasSeenTour(storage: TourStorage | null, userId: string) {
  try {
    return storage?.getItem(tourStorageKey(userId)) != null;
  } catch {
    return true;
  }
}

/** Without readable storage the tour is never forced, to avoid showing it on every visit. */
export function shouldShowTour(storage: TourStorage | null, userId: string) {
  return storage !== null && !hasSeenTour(storage, userId);
}

export function markTourSeen(storage: TourStorage | null, userId: string) {
  try {
    storage?.setItem(tourStorageKey(userId), new Date().toISOString());
  } catch {
    // The tour simply shows again later when storage is unavailable.
  }
}

const welcome: TourStep = {
  id: 'welcome',
  title: 'Bienvenido al portal',
  description:
    'Este recorrido breve muestra las zonas principales. Puedes omitirlo en cualquier momento y volver a verlo con el botón Ver recorrido.',
};

const library: TourStep = {
  id: 'library',
  selector: target('nav-library'),
  title: 'Biblioteca',
  description: 'Aquí encuentras las normas de la familia ISO/IEC 29110 y sus guías.',
};

const relaunch: TourStep = {
  id: 'relaunch',
  selector: target('tour-relaunch'),
  title: 'Volver a ver el recorrido',
  description: 'Usa este botón cuando quieras repetir esta guía.',
};

const steps: Record<TourUser['role'], TourStep[]> = {
  administrator: [
    welcome,
    library,
    {
      id: 'catalog-admin',
      selector: target('catalog-admin'),
      title: 'Administración del catálogo',
      description: 'Crea, edita y organiza las normas que ve el resto de los usuarios.',
    },
    {
      id: 'users',
      selector: target('nav-users'),
      title: 'Usuarios',
      description: 'Agrega cuentas, cambia roles y da de baja a quienes ya no necesitan acceso.',
    },
    relaunch,
  ],
  evaluator: [
    welcome,
    library,
    {
      id: 'evaluations',
      selector: target('nav-evaluations'),
      title: 'Evaluaciones',
      description: 'Elige una organización o proyecto y retoma sus evaluaciones.',
    },
    {
      id: 'subject',
      selector: target('subject-selector'),
      title: 'Organización o proyecto',
      description: 'Selecciona o registra a quién evalúas. Se recuerda para la próxima vez.',
    },
    {
      id: 'standard-card',
      title: 'De la norma a la lista de verificación',
      description:
        'En la Biblioteca abre la ficha de una norma y elige Evaluar esta norma. Después marca cada práctica con un clic: Cumple, Cumple parcialmente, No cumple o No aplica.',
    },
    {
      id: 'evidence',
      title: 'Observaciones y evidencias',
      description:
        'El botón con el clip de cada práctica abre el panel para registrar observaciones, responsable, acción de mejora y evidencia por enlace o archivo.',
    },
    {
      id: 'gaps',
      title: 'Resumen y brechas',
      description:
        'La pestaña Resumen y brechas muestra el cumplimiento por proceso y permite filtrar las brechas en la lista.',
    },
    {
      id: 'reports',
      title: 'Reportes',
      description: 'Desde la pestaña Reportes descarga el resultado en PDF o XLSX, o envíalo por correo.',
    },
    relaunch,
  ],
  consultant: [
    welcome,
    library,
    {
      id: 'search',
      selector: target('catalog-search'),
      title: 'Búsqueda',
      description: 'Escribe un código, un título o una palabra clave para encontrar una norma.',
    },
    {
      id: 'cards',
      selector: target('catalog-list'),
      title: 'Fichas de normas',
      description:
        'Selecciona una norma para ver su propósito, a quién está dirigida y qué cubre.',
    },
    {
      id: 'map',
      selector: target('catalog-map'),
      title: 'Mapa de normas relacionadas',
      description: 'Despliega el mapa para ver cómo se relacionan las partes de la familia.',
    },
    relaunch,
  ],
};

export const tourStepsFor = (role: TourUser['role']): TourStep[] => [...steps[role]];

export const availableSteps = (list: TourStep[], exists: (selector: string) => boolean) =>
  list.filter(({ selector }) => !selector || exists(selector));

/** Returns the steps to show, or null when the tour must not appear. */
export function planTour(options: {
  storage: TourStorage | null;
  user: TourUser;
  exists: (selector: string) => boolean;
  force?: boolean;
}): TourStep[] | null {
  const { storage, user, exists, force = false } = options;
  if (!force && !shouldShowTour(storage, user.id)) return null;
  const list = availableSteps(tourStepsFor(user.role), exists);
  return list.length ? list : null;
}
