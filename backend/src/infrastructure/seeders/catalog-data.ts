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
    'free',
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
    'reference',
    'Orienta a los equipos que comienzan a formalizar las prácticas de sus proyectos de software.',
  ],
  [
    '29110-5-1-2',
    'Guía del Perfil Básico',
    '2011',
    'guide',
    51153,
    'reference',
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
    'free',
    'Presenta orientaciones para aplicar el grupo genérico de perfiles en un contexto de desarrollo ágil.',
  ],
  [
    '29110-5-6-1',
    'Ingeniería de sistemas, Perfil de Entrada',
    '2015',
    'guide',
    66342,
    'free',
    'Orienta la gestión y la realización inicial de sistemas en entidades muy pequeñas.',
  ],
  [
    '29110-5-6-2',
    'Ingeniería de sistemas, Perfil Básico',
    '2014',
    'guide',
    63371,
    'free',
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
    [
      '¿Se distinguieron las especificaciones de perfil de sus guías de aplicación?',
      'Mapa de documentos',
    ],
    [
      '¿Se registraron los límites de la entidad o proyecto que utilizará la serie?',
      'Ficha de alcance',
    ],
    [
      '¿El equipo sabe dónde consultar la edición oficial de los documentos seleccionados?',
      'Registro de referencias',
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
    [
      '¿El glosario explica qué entiende el proyecto por perfil y entidad muy pequeña?',
      'Glosario con definiciones',
    ],
    [
      '¿Se registraron los términos ambiguos y su interpretación acordada?',
      'Registro de acuerdos de lenguaje',
    ],
    [
      '¿Las definiciones del equipo tienen referencias que permitan revisar su origen?',
      'Glosario con fuentes',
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
    [
      '¿Se documentaron los criterios usados para seleccionar el grupo de perfiles?',
      'Criterios de selección',
    ],
    [
      '¿Se identificó qué especificación define el perfil y qué guía apoya su implantación?',
      'Inventario de documentos',
    ],
    [
      '¿La decisión sobre el perfil se revisa si cambia el tipo o alcance del proyecto?',
      'Registro de revisión del perfil',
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
    [
      '¿Se acordó cómo se recogerán y verificarán las evidencias?',
      'Procedimiento de evaluación',
    ],
    [
      '¿Se aplicó un criterio uniforme para distinguir los resultados confirmados de los pendientes?',
      'Registro de decisiones',
    ],
    [
      '¿El informe comunica el alcance, los hallazgos y las limitaciones de la evaluación?',
      'Informe de evaluación',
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
    [
      '¿Se identificó un organismo de certificación y se verificó su alcance?',
      'Ficha del organismo consultado',
    ],
    [
      '¿El equipo conserva los documentos que sustentan el alcance propuesto para la certificación?',
      'Expediente de preparación',
    ],
    [
      '¿Se comprobó cómo se gestionarán los hallazgos y sus evidencias?',
      'Plan de tratamiento de hallazgos',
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
    [
      '¿Se relacionaron los objetivos de proceso del perfil con actividades del proyecto?',
      'Matriz de objetivos y actividades',
    ],
    [
      '¿Se documentó qué productos de trabajo corresponden a cada resultado esperado?',
      'Inventario de productos de trabajo',
    ],
    [
      '¿Se revisó la cobertura de los resultados aplicables antes de aprobar la configuración entregada?',
      'Registro de revisión de cobertura',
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
    [
      '¿El equipo conserva una descripción breve de lo que el cliente necesita?',
      'Registro de necesidades',
    ],
    [
      '¿Se revisa el trabajo pendiente antes de comprometer la entrega?',
      'Lista de tareas revisada',
    ],
    [
      '¿Se identifica qué versión se entregó y quién confirmó su recepción?',
      'Constancia de entrega',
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
    [
      '¿Los equipos hacen visibles sus hitos y compromisos en un calendario común?',
      'Calendario multiproyecto',
    ],
    [
      '¿Se revisan los riesgos que afectan a más de un proyecto o equipo?',
      'Registro de riesgos compartidos',
    ],
    [
      '¿Existen acuerdos sobre criterios de integración y liberación entre equipos?',
      'Acuerdo de integración',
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
    [
      '¿Se revisan resultados y tendencias frente a objetivos de la organización?',
      'Reporte de desempeño',
    ],
    [
      '¿Las mejoras priorizadas tienen responsables y un criterio de seguimiento?',
      'Plan de mejora',
    ],
    [
      '¿Se transfiere conocimiento entre proyectos para sostener las prácticas de la entidad?',
      'Registro de transferencia',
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
    [
      '¿Se definen horarios, canales y responsables para atender solicitudes?',
      'Procedimiento de atención',
    ],
    [
      '¿Se mide la calidad del servicio con indicadores acordados?',
      'Registro de niveles de servicio',
    ],
    [
      '¿Las interrupciones recurrentes generan acciones de mejora y seguimiento?',
      'Plan de acciones del servicio',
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
    [
      '¿El equipo acuerda criterios claros para considerar que un incremento está terminado?',
      'Criterios acordados de terminación',
    ],
    [
      '¿Al planificar un ciclo se revisan su objetivo, capacidad y dependencias?',
      'Plan del ciclo',
    ],
    [
      '¿Se registran acciones concretas de mejora al revisar la forma de trabajo?',
      'Registro de retrospectiva',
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
    [
      '¿Se identificaron los usuarios y el contexto en el que operará el sistema?',
      'Descripción del contexto de uso',
    ],
    [
      '¿Se documentaron las interfaces que podrían afectar la integración?',
      'Inventario de interfaces',
    ],
    [
      '¿Se definió cómo se comprobará la entrega del sistema contra las necesidades iniciales?',
      'Criterios de entrega',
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
    [
      '¿Se controlan las versiones de componentes, interfaces y documentación del sistema?',
      'Registro de configuración del sistema',
    ],
    [
      '¿Las comprobaciones cubren los requisitos asignados a cada componente?',
      'Matriz de verificación',
    ],
    [
      '¿Se registró la validación del sistema integrado en su contexto de uso?',
      'Informe de validación',
    ],
  ],
};

// Contexto para la selección académica de ediciones. Los textos son explicaciones del equipo.
export const catalogDetails: Record<
  string,
  readonly [string, string, string[], string]
> = {
  '29110-1-1': [
    'Equipos pequeños, clientes y personas que comienzan a estudiar la serie.',
    'Orientar la selección del documento o perfil adecuado.',
    ['Entrada', 'Básico', 'Intermedio', 'Avanzado'],
    'Describe las características de una entidad muy pequeña, el propósito de los perfiles y la relación entre las partes de la serie.',
  ],
  '29110-1-2': [
    'Entidades muy pequeñas, evaluadores y quienes redactan o aplican las guías.',
    'Mantener un vocabulario coherente al usar la serie.',
    ['Todos los perfiles'],
    'Reúne definiciones y referencias terminológicas que ayudan a interpretar las especificaciones y guías.',
  ],
  '29110-2-1': [
    'Responsables de seleccionar perfiles y equipos que diseñan normas o guías.',
    'Explicar cómo se organizan, describen y clasifican los perfiles.',
    ['Entrada', 'Básico', 'Intermedio', 'Avanzado'],
    'Explica la taxonomía y la correspondencia entre perfiles, especificaciones y guías de aplicación.',
  ],
  '29110-3-1': [
    'Evaluadores y equipos que preparan una revisión de sus procesos.',
    'Orientar la planificación y ejecución de una evaluación de procesos.',
    ['Todos los perfiles'],
    'Describe el alcance, la revisión de evidencias y el uso de los resultados para evaluar prácticas o planificar mejoras.',
  ],
  '29110-3-2': [
    'Entidades que buscan certificación, solicitantes y organismos de evaluación.',
    'Explicar el esquema usado para evaluar y certificar la conformidad.',
    ['Perfiles sujetos al esquema de certificación'],
    'La ficha oficial enlaza a la enmienda de 2025. El esquema base es de 2018 y se incluye como fuente adicional.',
  ],
  '29110-4-1': [
    'Equipos de software y personas que revisan el cumplimiento del perfil elegido.',
    'Identificar los resultados de proceso exigidos por los perfiles genéricos de software.',
    ['Entrada', 'Básico', 'Intermedio', 'Avanzado'],
    'Presenta objetivos y resultados esperados de los perfiles genéricos y ayuda a vincularlos con los productos del proyecto.',
  ],
  '29110-5-1-1': [
    'Equipos que empiezan a organizar proyectos pequeños de software.',
    'Guiar la aplicación inicial de prácticas de gestión e implementación.',
    ['Entrada'],
    'Aborda el alcance, el trabajo y la entrega de software. Se conserva la edición de 2012 pedida por la guía académica. ISO la retiró y enlaza una edición de 2025.',
  ],
  '29110-5-1-2': [
    'Entidades muy pequeñas que gestionan y desarrollan un proyecto de software.',
    'Orientar la aplicación del Perfil Básico mediante prácticas de GP e IS.',
    ['Básico'],
    'Cubre planificación, seguimiento, requisitos, diseño, construcción, pruebas y entrega. La lista académica corresponde a 2011. ISO retiró esa edición y enlaza una de 2025.',
  ],
  '29110-5-1-3': [
    'Entidades que coordinan varios proyectos y comparten recursos entre equipos.',
    'Apoyar la gestión y la implementación en un entorno multiproyecto.',
    ['Intermedio'],
    'Amplía las prácticas del Perfil Básico con coordinación del trabajo, control de configuración y seguimiento entre proyectos.',
  ],
  '29110-5-1-4': [
    'Entidades con prácticas establecidas que buscan sostener y mejorar sus operaciones.',
    'Orientar la mejora de procesos y la sostenibilidad de la entidad.',
    ['Avanzado'],
    'Trata la gestión de resultados, el uso de activos y la mejora de prácticas a escala organizacional.',
  ],
  '29110-5-3': [
    'Entidades muy pequeñas que prestan servicios y atienden solicitudes.',
    'Organizar la puesta en operación y el seguimiento de los servicios.',
    ['Prestación de servicios'],
    'Aborda acuerdos de servicio, atención de incidentes, seguimiento de la operación y acciones de mejora.',
  ],
  '29110-5-4': [
    'Equipos pequeños que desarrollan software con métodos ágiles.',
    'Relacionar las prácticas del grupo genérico con el trabajo iterativo.',
    ['Grupo genérico de software'],
    'Orienta cómo planificar ciclos, revisar incrementos y aprovechar la retroalimentación durante el desarrollo.',
  ],
  '29110-5-6-1': [
    'Equipos pequeños que comienzan a desarrollar sistemas con varios componentes.',
    'Introducir prácticas de gestión y realización de sistemas.',
    ['Entrada de ingeniería de sistemas'],
    'Cubre necesidades, componentes, interfaces y preparación de las primeras comprobaciones del sistema.',
  ],
  '29110-5-6-2': [
    'Entidades que integran elementos de hardware, software u otros componentes.',
    'Aplicar el Perfil Básico de ingeniería de sistemas a un proyecto integrado.',
    ['Básico de ingeniería de sistemas'],
    'Aborda requisitos, arquitectura, configuración, integración, verificación y validación del sistema.',
  ],
};

export const relatedOfficialPages: Record<string, readonly [string, number]> = {
  '29110-3-2': ['Esquema de certificación de 2018', 62732],
  '29110-5-1-1': ['Edición de Entrada 2025', 85420],
  '29110-5-1-2': ['Edición Básica 2025', 82669],
};
