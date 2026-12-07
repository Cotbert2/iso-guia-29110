// Original verification prompts by task, based on Tables 6–15 of ISO/IEC TR 29110-5-1-2:2011.
// GP and IS are the Spanish abbreviations used in the course guide.
export const basicActivities = [
  [
    'GP',
    'GP.1',
    'Planificación',
    [
      [
        'Revisar el enunciado del trabajo con las personas involucradas.',
        'Enunciado revisado',
      ],
      [
        'Acordar con el cliente cómo se realizará la entrega y cómo se comprobará su aceptación.',
        'Instrucciones de entrega',
      ],
      [
        'Desglosar el trabajo en tareas y establecer sus dependencias.',
        'Lista de tareas',
      ],
      [
        'Estimar cuánto tiempo requiere cada tarea prevista.',
        'Estimaciones de duración',
      ],
      [
        'Detallar los recursos humanos, materiales y técnicos necesarios y su disponibilidad.',
        'Inventario de recursos',
      ],
      [
        'Definir quién integra el equipo y qué responsabilidad asume cada persona.',
        'Asignación de responsabilidades',
      ],
      [
        'Asignar las fechas de inicio y fin a las tareas previstas.',
        'Cronograma',
      ],
      [
        'Estimar y dejar registrado el esfuerzo y el costo del proyecto.',
        'Estimación de esfuerzo y costo',
      ],
      [
        'Identificar riesgos del proyecto y prever una respuesta para cada uno.',
        'Registro de riesgos',
      ],
      [
        'Acordar cómo se controlarán las versiones y las copias del repositorio.',
        'Estrategia de control de versiones',
      ],
      [
        'Reunir la planificación en una versión coherente del plan.',
        'Plan del proyecto',
      ],
      [
        'Incorporar al plan el alcance, la descripción del producto y los fines del trabajo.',
        'Plan del proyecto',
      ],
      [
        'Verificar el plan y resolver las observaciones de la revisión.',
        'Resultado de verificación del plan',
      ],
      [
        'Revisar el plan con el cliente y registrar su aceptación o ajustes.',
        'Registro de acuerdos',
      ],
      [
        'Preparar el repositorio de acuerdo con la estrategia de control de versiones.',
        'Repositorio del proyecto',
      ],
    ],
  ],
  [
    'GP',
    'GP.2',
    'Ejecución del plan',
    [
      [
        'Dar seguimiento a la ejecución y registrar los avances observados.',
        'Informe de avance',
      ],
      [
        'Evaluar el impacto de las solicitudes de cambio sobre costo, plazo y requisitos técnicos.',
        'Solicitud de cambio evaluada',
      ],
      [
        'Revisar con el equipo problemas, riesgos y compromisos, y dar seguimiento a los acuerdos.',
        'Acta del equipo',
      ],
      [
        'Revisar los acuerdos con el cliente y registrar las decisiones que afectan la entrega.',
        'Acta con el cliente',
      ],
      [
        'Generar copias de seguridad del repositorio siguiendo la estrategia acordada.',
        'Registro de copia',
      ],
      [
        'Recuperar el repositorio a partir de una copia cuando sea necesario.',
        'Registro de recuperación',
      ],
    ],
  ],
  [
    'GP',
    'GP.3',
    'Evaluación y control',
    [
      [
        'Comparar el avance real con lo previsto en el plan.',
        'Evaluación de avance',
      ],
      [
        'Registrar y dar seguimiento a las acciones correctivas por desviaciones o problemas.',
        'Registro de correcciones',
      ],
      [
        'Identificar cambios de requisitos o del plan y tramitar las solicitudes correspondientes.',
        'Solicitud de cambio',
      ],
    ],
  ],
  [
    'GP',
    'GP.4',
    'Cierre',
    [
      [
        'Formalizar el cierre del proyecto mediante la aceptación de la entrega acordada.',
        'Acta de aceptación',
      ],
      [
        'Actualizar el repositorio con la configuración final del software y sus productos de trabajo.',
        'Repositorio actualizado',
      ],
    ],
  ],
  [
    'IS',
    'IS.1',
    'Inicio de implementación',
    [
      [
        'Revisar con el equipo el plan vigente para entender el trabajo técnico asignado.',
        'Plan revisado',
      ],
      [
        'Preparar los entornos de implementación según las necesidades del proyecto.',
        'Registro de configuración',
      ],
    ],
  ],
  [
    'IS',
    'IS.2',
    'Análisis de requisitos',
    [
      ['Asignar las tareas de análisis al equipo.', 'Asignaciones del plan'],
      [
        'Registrar o actualizar los requisitos del software con suficiente detalle para revisarlos.',
        'Especificación de requisitos',
      ],
      [
        'Verificar los requisitos y resolver las observaciones antes de aprobarlos internamente.',
        'Resultados de verificación',
      ],
      [
        'Validar con el cliente que los requisitos describen la solución esperada.',
        'Resultados de validación',
      ],
      [
        'Preparar una versión inicial de la documentación de usuario cuando corresponda.',
        'Guía preliminar de usuario',
      ],
      [
        'Revisar y aprobar la guía preliminar cuando sea un entregable previsto.',
        'Resultados de revisión de la guía',
      ],
      [
        'Incorporar los requisitos y la documentación aprobada al conjunto de elementos versionados.',
        'Configuración del software',
      ],
    ],
  ],
  [
    'IS',
    'IS.3',
    'Diseño',
    [
      [
        'Asignar las tareas de diseño y preparación de pruebas.',
        'Asignaciones del plan',
      ],
      [
        'Revisar los requisitos para identificar las decisiones que debe cubrir el diseño.',
        'Requisitos analizados',
      ],
      [
        'Describir o actualizar la arquitectura y el diseño detallado de los componentes.',
        'Diseño del software',
      ],
      [
        'Revisar el diseño y corregir las observaciones antes de aprobarlo.',
        'Resultados de verificación del diseño',
      ],
      [
        'Definir o actualizar los casos y procedimientos de prueba a partir del diseño y los requisitos.',
        'Casos y procedimientos de prueba',
      ],
      [
        'Revisar que los casos y procedimientos sean aplicables y verificables.',
        'Resultados de revisión de pruebas',
      ],
      [
        'Actualizar las relaciones entre requisitos, diseño y pruebas.',
        'Registro de trazabilidad',
      ],
      [
        'Agregar al control de versiones el diseño y los productos de prueba revisados.',
        'Configuración del software',
      ],
    ],
  ],
  [
    'IS',
    'IS.4',
    'Construcción',
    [
      [
        'Asignar las tareas de construcción a los integrantes del equipo.',
        'Asignaciones del plan',
      ],
      [
        'Revisar el diseño de los componentes antes de construirlos.',
        'Diseño revisado',
      ],
      [
        'Implementar o actualizar los componentes de acuerdo con el diseño.',
        'Componentes del software',
      ],
      [
        'Preparar y ejecutar pruebas unitarias para comprobar los componentes.',
        'Resultados unitarios',
      ],
      [
        'Corregir defectos y repetir las comprobaciones pertinentes.',
        'Componentes corregidos',
      ],
      [
        'Vincular los componentes construidos con el diseño y los requisitos.',
        'Registro de trazabilidad',
      ],
      [
        'Incorporar los componentes comprobados al conjunto de software versionado.',
        'Configuración del software',
      ],
    ],
  ],
  [
    'IS',
    'IS.5',
    'Integración y pruebas',
    [
      [
        'Distribuir las actividades de integración y prueba en el equipo.',
        'Asignaciones del plan',
      ],
      [
        'Revisar los casos y procedimientos de prueba antes de integrarlos al trabajo.',
        'Casos y procedimientos revisados',
      ],
      [
        'Integrar los componentes según el diseño y las dependencias previstas.',
        'Software integrado',
      ],
      [
        'Ejecutar las pruebas del software integrado y registrar los resultados.',
        'Informe de pruebas',
      ],
      [
        'Corregir defectos y volver a comprobar las funciones afectadas.',
        'Registro de defectos y nuevas pruebas',
      ],
      [
        'Actualizar la trazabilidad después de las correcciones que afecten los elementos vinculados.',
        'Registro de trazabilidad',
      ],
      [
        'Preparar las instrucciones de operación cuando estén acordadas como entregable.',
        'Guía de operación',
      ],
      [
        'Revisar y aprobar las instrucciones de operación cuando correspondan.',
        'Resultados de revisión de operación',
      ],
      [
        'Completar la documentación de usuario prevista en el plan.',
        'Manual de usuario',
      ],
      [
        'Verificar y aprobar el manual de usuario, con participación del cliente si corresponde.',
        'Resultados de revisión del manual',
      ],
      [
        'Versionar el software probado y sus elementos de prueba, operación y uso.',
        'Configuración del software',
      ],
    ],
  ],
  [
    'IS',
    'IS.6',
    'Entrega del producto',
    [
      [
        'Asignar las tareas técnicas de preparación y entrega.',
        'Asignaciones del plan',
      ],
      [
        'Revisar la configuración que se va a entregar y sus componentes.',
        'Configuración revisada',
      ],
      [
        'Documentar la información que permitirá mantener la configuración entregada.',
        'Documentación de mantenimiento',
      ],
      [
        'Revisar y aprobar la documentación de mantenimiento.',
        'Resultado de verificación de mantenimiento',
      ],
      [
        'Agregar la documentación aprobada a la configuración final versionada.',
        'Configuración final del software',
      ],
      [
        'Entregar la configuración del software de acuerdo con las instrucciones acordadas.',
        'Entrega del software',
      ],
    ],
  ],
] as const;
