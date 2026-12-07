// Editions listed by the course guide. Withdrawn editions remain identifiable by edition.
export const catalogEntries = [
  [
    '29110-1-1',
    'Visión general',
    '2024',
    'overview',
    85337,
    'free',
    'Presenta la familia, el concepto de entidad muy pequeña y la organización de sus perfiles.',
  ],
  [
    '29110-1-2',
    'Vocabulario',
    '2024',
    'overview',
    85338,
    'paid',
    'Reúne los términos que permiten interpretar de forma consistente la familia de normas.',
  ],
  [
    '29110-2-1',
    'Marco y taxonomía',
    '2015',
    'profile',
    62712,
    'paid',
    'Explica cómo se estructuran y relacionan las especificaciones, los perfiles y las guías.',
  ],
  [
    '29110-3-1',
    'Guía de evaluación',
    '2020',
    'assessment_certification',
    71951,
    'paid',
    'Orienta la revisión de las prácticas de proceso y de las evidencias que respaldan los resultados.',
  ],
  [
    '29110-3-2',
    'Esquema de certificación de conformidad',
    '2018/Amd 1:2025',
    'assessment_certification',
    91116,
    'paid',
    'Describe el esquema de certificación y la enmienda relativa al intervalo de recertificación.',
  ],
  [
    '29110-4-1',
    'Especificaciones de perfiles de software',
    '2018',
    'profile',
    67223,
    'paid',
    'Define los requisitos de los perfiles genéricos de ingeniería de software.',
  ],
  [
    '29110-5-1-1',
    'Guía del Perfil de Entrada',
    '2012',
    'guide',
    60389,
    'paid',
    'Orienta a los equipos que comienzan a formalizar las prácticas de sus proyectos de software.',
  ],
  [
    '29110-5-1-2',
    'Guía del Perfil Básico',
    '2011',
    'guide',
    51153,
    'paid',
    'Integra la gestión de proyectos y la implementación del software en equipos pequeños que trabajan en un proyecto.',
  ],
  [
    '29110-5-1-3',
    'Guía del Perfil Intermedio',
    '2017',
    'guide',
    69603,
    'paid',
    'Amplía la gestión y la implementación para entidades con varios proyectos y equipos.',
  ],
  [
    '29110-5-1-4',
    'Guía del Perfil Avanzado',
    '2018',
    'guide',
    72898,
    'paid',
    'Incorpora prácticas para sostener la operación, reutilizar activos y mejorar los procesos en la entidad.',
  ],
  [
    '29110-5-3',
    'Guía de entrega de servicios',
    '2018',
    'guide',
    69049,
    'paid',
    'Orienta las actividades necesarias para coordinar y prestar servicios a los clientes.',
  ],
  [
    '29110-5-4',
    'Guía de desarrollo ágil',
    '2025',
    'guide',
    82668,
    'paid',
    'Presenta orientaciones para aplicar el grupo genérico de perfiles en un contexto de desarrollo ágil.',
  ],
  [
    '29110-5-6-1',
    'Ingeniería de sistemas, Perfil de Entrada',
    '2015',
    'guide',
    66342,
    'paid',
    'Orienta la gestión y la realización inicial de sistemas en entidades muy pequeñas.',
  ],
  [
    '29110-5-6-2',
    'Ingeniería de sistemas, Perfil Básico',
    '2014',
    'guide',
    63371,
    'paid',
    'Orienta el desarrollo de sistemas que pueden reunir hardware, software y otros componentes.',
  ],
] as const;

// Orientative questions for parts that do not provide the Basic Profile task list.
export const relatedChecklists: Record<
  string,
  ReadonlyArray<readonly [string, string]>
> = {
  '29110-1-1': [
    [
      '¿El equipo conoce las características de una entidad muy pequeña y las utiliza para describir su contexto?',
      'Descripción del contexto',
    ],
    [
      '¿El equipo puede explicar qué perfil de la familia corresponde a su proyecto?',
      'Justificación del perfil seleccionado',
    ],
  ],
  '29110-1-2': [
    [
      '¿El equipo documenta los términos que emplea para describir sus procesos y productos?',
      'Glosario del proyecto',
    ],
    [
      '¿Las fichas y documentos utilizan de manera coherente los términos definidos?',
      'Revisión del glosario y de las fichas',
    ],
  ],
  '29110-2-1': [
    [
      '¿Se identificaron el grupo de perfiles y los documentos aplicables al contexto del proyecto?',
      'Selección documentada de perfiles',
    ],
    [
      '¿Se puede relacionar cada práctica evaluada con el perfil que la describe?',
      'Matriz de correspondencia',
    ],
  ],
  '29110-3-1': [
    [
      '¿Se definieron el alcance, los responsables y los criterios de la evaluación?',
      'Plan de evaluación',
    ],
    [
      '¿Cada resultado se puede justificar con evidencias identificables?',
      'Registro de evidencias',
    ],
  ],
  '29110-3-2': [
    [
      '¿Se ha identificado el alcance del esquema y las partes involucradas en la conformidad?',
      'Registro del alcance y de las partes',
    ],
    [
      '¿La preparación de la evaluación considera la edición y enmienda aplicables?',
      'Referencias del esquema',
    ],
  ],
  '29110-4-1': [
    [
      '¿Se identificaron los resultados de proceso del perfil de software seleccionado?',
      'Lista de resultados esperados',
    ],
    [
      '¿Los productos del proyecto aportan evidencia de los resultados aplicables?',
      'Matriz de resultados y evidencias',
    ],
  ],
  '29110-5-1-1': [
    [
      '¿El equipo registra el alcance, las responsabilidades y la entrega prevista?',
      'Plan inicial',
    ],
    [
      '¿La versión entregada se puede rastrear hasta sus comprobaciones básicas?',
      'Registro de entrega y pruebas',
    ],
  ],
  '29110-5-1-3': [
    [
      '¿Se coordinan dependencias y recursos compartidos entre los proyectos y equipos?',
      'Planificación de proyectos',
    ],
    [
      '¿Cada equipo conserva una referencia clara de su configuración y sus entregas?',
      'Registro de configuración',
    ],
  ],
  '29110-5-1-4': [
    [
      '¿La entidad analiza el desempeño de sus proyectos para decidir mejoras?',
      'Registro de mejoras',
    ],
    [
      '¿Se identifican activos reutilizables y se controla la forma de usarlos?',
      'Inventario de activos',
    ],
  ],
  '29110-5-3': [
    [
      '¿Se acordaron el alcance del servicio y los responsables de entregarlo?',
      'Acuerdo de servicio',
    ],
    [
      '¿Se registran y revisan los incidentes que afectan la prestación?',
      'Registro de incidentes',
    ],
  ],
  '29110-5-4': [
    [
      '¿El equipo ordena y revisa periódicamente el trabajo pendiente?',
      'Lista priorizada',
    ],
    [
      '¿Se revisan los incrementos y se registran los ajustes que resultan de la retroalimentación?',
      'Evidencia de revisión',
    ],
  ],
  '29110-5-6-1': [
    [
      '¿Se han identificado las necesidades del sistema y sus componentes principales?',
      'Descripción inicial del sistema',
    ],
    [
      '¿Se prevé cómo se comprobará que los componentes funcionan en conjunto?',
      'Plan de integración',
    ],
  ],
  '29110-5-6-2': [
    [
      '¿El equipo mantiene la relación entre requisitos del sistema, arquitectura y comprobaciones?',
      'Matriz de trazabilidad del sistema',
    ],
    [
      '¿Se verifica la interacción entre los componentes que integran el sistema?',
      'Resultados de integración',
    ],
  ],
};
