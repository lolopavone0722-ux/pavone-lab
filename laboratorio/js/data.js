// Contenido del laboratorio. TODO número de este archivo sale de la bitácora del proyecto (resultados con criterio
// fijado antes y examen abierto una sola vez). Si cambiás un número, citá de dónde sale. Nada de FinalSpark más allá
// de resúmenes: sus datos son confidenciales.

export const COLORS = {
  humano: '#0072B2', raton: '#009E73', rata: '#E69F00', rataEst: '#CC79A7', finalspark: '#56B4E9', eeg: '#F0E442', alerta: '#D55E00',
};

// estado de cada sala: ok = confirmado, dudoso = exploratorio o no concluyente, no = no sirvió, curso = en curso
export const ESTADOS = {
  ok: { color: '#3ecf8e', simple: 'Confirmado', cient: 'Confirmado con examen' },
  dudoso: { color: '#F0E442', simple: 'A medias', cient: 'Exploratorio / no concluyente' },
  no: { color: '#aab4c0', simple: 'No sirvió (y se muestra igual)', cient: 'No aprobó' },
  curso: { color: '#56B4E9', simple: 'En curso', cient: 'En desarrollo' },
};

export const SALAS = [
  {
    id: 'hall', nombre: 'Hall de entrada', estado: 'curso', cientifico: 'pulso', pos: [0, 0, 7.2],
    simple: [
      'Pavone Lab prueba, con reglas fijadas de antemano, si la actividad de neuronas vivas grabadas en placa le sirve a una IA.',
      'Cada fuente de neuronas tiene su "gemelo digital": un modelo que imita cómo dispara esa red.',
      'Lo que sirve entra al "licuado", un equipo de módulos con etiqueta. Lo que no sirve, se dice tal cual.',
    ],
    cient: [
      'Programa de investigación independiente (Buenos Aires) con prerregistro: criterio con huella SHA-256 antes de mirar, examen aparte abierto una vez y tres rivales obligatorios.',
      'Fuentes públicas: DANDI 001603, 002020 y 001611; OpenNeuro ds003061; ERP CORE; SEEG Parmigiani 2022. FinalSpark: solo resultados resumen (datos confidenciales).',
      'Hoy el licuado tiene un módulo: la memoria de la especie (EEG), confirmado en la N170 con 25 personas nuevas.',
    ],
    reglas: [
      'El criterio de éxito se fija ANTES de mirar el resultado.',
      'Una parte de los datos queda guardada como examen y se abre una sola vez.',
      'Todo se compara contra tres rivales: el gemelo v0 (azar puro), un reservorio artificial y una IA normal.',
      'Honestidad total: "no sirvió" también es un resultado.',
    ],
  },
  {
    id: 'mapas', nombre: 'Sala de Mapas Humanos (EEG/SEEG)', estado: 'ok', cientifico: 'quiroga', color: COLORS.eeg, pos: [-6.2, 0, -1.2],
    simple: [
      'La "memoria de la especie": el mapa de cómo responden los cerebros de otras personas permite leer a una persona nueva con pocos datos propios, o con ninguno.',
      'Es como aprender a manejar un auto nuevo: ya sabés dónde está el freno porque manejaste otros.',
      'Pasó cuatro exámenes en 37 personas nuevas. Es el primer y único módulo aceptado del licuado.',
    ],
    cient: [
      'Prior poblacional (mapa de pesos LDA de otras personas) mezclado con datos propios con un peso que depende de N.',
      'Examen N170 (25 personas, criterio v2 revisado): mezcla − mapa solo +0,017 [+0,006; +0,028], 17/25; − 1:1 +0,029 [+0,014; +0,044], 19/25; − IA normal +0,105, 22/25.',
      'Límites medidos: vale dentro de un estudio y una tarea. No viaja a otro laboratorio, ni a otra tarea de las mismas personas, ni a grillas de superficie (ECoG).',
    ],
    tabla: {
      titulo: 'Exámenes de la memoria de la especie (AUC: 0,5 = azar, 1 = perfecto)',
      cols: ['Examen', 'Personas nuevas', 'Resultado'],
      filas: [
        ['SEEG, sin pulsos propios', '9 pacientes', 'mapa 0,764 contra distancia 0,746 (+0,018), 8 de 9'],
        ['EEG ds003061, 10 ensayos propios', '3', '+0,023 sobre la mejor plantilla, 3 de 3'],
        ['ERP CORE P3, sin datos propios', '25', 'mapa 0,756 contra plantilla 0,663 (+0,094), 21 de 25'],
        ['ERP CORE P3, 10 ensayos propios', '25', '0,750 contra 0,706 (+0,044), 18 de 25'],
        ['Kit N170 (caras contra autos), 10 caras', '25', 'kit 0,761 · mapa 0,744 · IA normal 0,664 · reservorio 0,617'],
      ],
      fuente: 'Datos: ERP CORE (Kappenman et al. 2021), OpenNeuro ds003061, SEEG Parmigiani et al. 2022',
    },
  },
  {
    id: 'mesa', nombre: 'Mesa de estimulación (cultivo virtual)', estado: 'curso', cientifico: 'rios', color: COLORS.humano, pos: [6.2, 0, -1.2],
    simple: [
      'Acá se "pincha" una red de neuronas simulada y se mira qué responde. Es un simulador de vuelo armado con las cajas negras de vuelos reales.',
      'Copiar cada neurona por separado funciona bien; juntarlas en una red que viva sola, todavía no.',
      'Cuando el estímulo usa una regla inventada por nosotros, se avisa: sirve para ensayar, no para descubrir biología.',
    ],
    cient: [
      'v1 (1.506 unidades humanas): copia por neurona +2,13 bits/spike sobre v0, 20/20; red libre explota a 184 Hz; mezclar fuentes empeora +21%.',
      'v3 "gemelo de dos niveles": ficha del latido error 0,24 contra 0,96 del v0 (desarrollo), con ráfagas copiadas, no emergentes.',
      'v4 (conexiones funcionales) NO APRUEBA en desarrollo; v5 (gemelo evocado) NO CONFIRMA en el sobre de reserva de FS437: el tejido estaba casi mudo ese día (0,17 contra 0,91 eventos por disparo).',
    ],
    aviso: 'Esta respuesta la decide nuestra regla, no el tejido. Sirve para ensayar protocolos, no para descubrir biología.',
  },
  {
    id: 'finalspark', nombre: 'Sala FinalSpark', estado: 'no', cientifico: 'rios', color: COLORS.finalspark, pos: [6.2, 0, 4.6],
    simple: [
      'Organoides humanos vivos de FinalSpark (Suiza), estimulados con electricidad. Acá solo mostramos resúmenes: los datos son confidenciales.',
      'Como procesador para una IA no sirvió: copia el estímulo como un cable que falla 30 a 36% de las veces.',
      'Sí vimos algo propio: responden con un "mapa" de dónde se los tocó (exploratorio).',
    ],
    cient: [
      'FS369 robustez (bloque 12): una IA chica lee dónde se estimuló, 69% por episodio (94% con 4 ventanas; azar 12,5%), sin separar del reloj del protocolo.',
      'FS437: el mapa no aparece después del tren (línea 1), la pista dentro del tren no confirmó (línea 1b), dos estímulos juntos dan ~0,65 de la suma (línea 2).',
      'Datos cedidos por FinalSpark para uso no comercial. Citar a FinalSpark. Nunca se publican datos ni links.',
    ],
  },
  {
    id: 'gusano', nombre: 'Sala del Gusano (C. elegans)', estado: 'ok', cientifico: 'sosa', color: COLORS.raton, pos: [-6.2, 0, 4.6],
    simple: [
      'En el gusano C. elegans, la actividad de una neurona A anticipa la de otra B, y eso se repite en gusanos nuevos.',
      'La memoria de otros gusanos, en cambio, no le ahorró trabajo a una IA con gusanos mutantes (no concluyente).',
    ],
    cient: [
      'Par A→B CONFIRMADO: +0,0071, 21/25, 200/200 barajados superados.',
      'Memoria WT → unc-31: NO CONCLUYENTE, D = +0,0016 de AUC (IC 95% −0,0028 a +0,0058), 7 de 12, p = 0,25.',
    ],
  },
  {
    id: 'archivo', nombre: 'Archivo', estado: 'no', cientifico: 'brandt', pos: [0, 0, -6.6],
    simple: [
      'Acá guardamos lo que no funcionó, con orgullo. Saber qué no sirve ahorra meses.',
    ],
    cient: ['Cada línea archivada tiene su ficha en la bitácora del proyecto.'],
    lista: [
      ['Retina de tití', 'No adapta con contraste fijo; pierde con los clásicos.'],
      ['Blob (Physarum)', 'Empata con Delaunay, pierde con la IA normal.'],
      ['Rata con estímulo', 'Se repite 9/9, pero un reservorio común lo hace mejor.'],
      ['Reloj NSQ', 'Exploración 6/8 (p = 0,036); examen no concluyente.'],
      ['Plantas', 'Señal de planta sí; anticipación no medible; memoria no.'],
      ['Cerebros completos (5 conectomas)', 'Ninguno le gana a su versión barajada ni a un reservorio.'],
    ],
  },
  {
    id: 'licuado', nombre: 'Tablero del Licuado', estado: 'ok', cientifico: 'varela', pos: [0, 0, -1.2],
    simple: [
      'El licuado es el "equipo" de piezas biológicas que trabaja para la IA. Una pieza entra solo si mejora en datos que no vio.',
      'Hoy hay UNA pieza adentro: la memoria de la especie.',
    ],
    cient: [
      'Regla de entrada: mejora en datos no vistos contra v0, reservorio e IA normal, con criterio sellado. Regla de permanencia: al sacarla, empeora.',
    ],
    adentro: [['Memoria de la especie (EEG)', 'Confirmada en la N170: con 10 caras, kit 0,761 contra IA normal 0,664 (25 personas).']],
    afuera: [
      ['Cultivo virtual v4/v5', 'No predice a dónde se propaga un estímulo mejor que una IA normal.'],
      ['Organoide como procesador', 'Solo copia el estímulo con mucho ruido.'],
      ['Conectomas y retina', 'Pierden con su versión barajada o con un reservorio.'],
    ],
    proximos: [
      'Demo "persona nueva sin calibrar".',
      'Mapa con covarianza entre personas.',
      'Mapa SEEG distribuible (solo uso no comercial).',
      'Gemelo evocado en FS369, mirando antes que el tejido esté activo (regla 84).',
    ],
  },
  {
    id: 'cuaderno', nombre: 'Mi cuaderno', estado: 'curso', cientifico: 'brandt', pos: [0, 0, 3.4],
    simple: [
      'Acá vas a diseñar tus propios experimentos: pregunta, criterio sellado antes de mirar, y veredicto contra los rivales. (Llega en la Fase 5.)',
      'Por ahora podés anotar ideas: quedan guardadas solo en esta compu.',
    ],
    cient: ['Fase 5: criterio con huella SHA-256 (WebCrypto), veredicto automático Pasa / No pasa / No concluyente, exportar a CSV y Markdown.'],
  },
];

export const CIENTIFICOS = [
  {
    id: 'varela', nombre: 'Dra. Inés Varela', cargo: 'Directora científica', sala: 'licuado', avatar: 'varela',
    especialidad: 'Visión general; decide qué entra al licuado y cuida las reglas de oro.',
    personalidad: 'Serena, firme, mira el panorama completo. Habla poco y al punto. Le importa más el método que el entusiasmo.',
    frase: '"Si no lo fijamos antes, no cuenta."',
    haciendo: 'Revisando si el mapa con covarianza entre personas merece una fase propia.',
  },
  {
    id: 'rios', nombre: 'Dr. Tomás Ríos', cargo: 'Electrofisiología y cultivos', sala: 'mesa', avatar: 'rios',
    especialidad: 'Maneja la Mesa de estimulación; explica el latido, las ráfagas y los protocolos de estímulo.',
    personalidad: 'Práctico, de taller, con humor seco. Usa ejemplos de herramientas y cables.',
    frase: '"Antes de pinchar, fijate que el tejido esté despierto."',
    haciendo: 'Preparando el gemelo evocado de FS369 y chequeando la actividad del día antes del examen.',
  },
  {
    id: 'quiroga', nombre: 'Dra. Mara Quiroga', cargo: 'Mapas humanos (EEG/SEEG)', sala: 'mapas', avatar: 'quiroga',
    especialidad: 'Experta en la memoria de la especie y en sus límites.',
    personalidad: 'Entusiasta pero precisa. Explica con comparaciones de la vida diaria y siempre dice dónde deja de funcionar.',
    frase: '"El mapa vale dentro de la tarea; afuera, cuidado."',
    haciendo: 'Armando la demo "persona nueva sin calibrar" con los números de la N170.',
  },
  {
    id: 'sosa', nombre: 'Lic. Joaquín Sosa', cargo: 'IA y reservorios', sala: 'gusano', avatar: 'sosa',
    especialidad: 'Arma los rivales (v0, reservorio, IA normal) y explica por qué ganan o pierden.',
    personalidad: 'Joven, rápido, nerd simpático. Compara todo con videojuegos y entrenamiento de modelos.',
    frase: '"Si no le gana al reservorio, no es magia: es eco."',
    haciendo: 'Probando que el reservorio rival no esté en desventaja injusta.',
  },
  {
    id: 'brandt', nombre: 'Dra. Elena Brandt', cargo: 'Revisora escéptica', sala: 'archivo', avatar: 'brandt',
    especialidad: 'Su trabajo es encontrar fallas. Pregunta contra qué rival, si se fijó antes y con cuántos datos.',
    personalidad: 'Seca, exigente, nunca felicita sin motivo. Respetuosa pero implacable con el método.',
    frase: '"¿Contra qué rival? ¿Lo fijaste antes? ¿Cuántos datos?"',
    haciendo: 'Auditando que ningún examen se haya mirado dos veces.',
  },
  {
    id: 'pulso', nombre: 'Pulso', cargo: 'Guía del laboratorio', sala: 'hall', avatar: null,
    especialidad: 'Te lleva de recorrida y explica todo sin palabras difíciles.',
    personalidad: 'Robot amigable, curioso y breve. Habla como un compañero que te muestra la casa.',
    frase: '"¿Arrancamos el recorrido?"',
    haciendo: 'Esperando visitas en el hall.',
  },
];

export const GLOSARIO = {
  'AUC': ['De 100 veces que el modelo compara un caso bueno con uno malo, cuántas acierta (en tanto por uno). 0,5 = azar, 1 = perfecto.', 'AUC 0,76 = acierta 76 de cada 100 comparaciones.'],
  'reservorio': ['Una red artificial al azar que hace eco de lo que recibe; solo se entrena la salida.', 'Como tirar una piedra a un estanque y leer las ondas.'],
  'gemelo v0': ['Un gemelo de azar puro: mismas neuronas y tasas, sin ninguna estructura. Es el rival mínimo.', 'Si no le ganás al v0, no tenés nada.'],
  'IA normal': ['Un modelo estándar entrenado solo con los datos de la tarea, sin nada biológico.', 'El rival "de fábrica".'],
  'licuado': ['El equipo de piezas biológicas que trabaja para la IA. Cada pieza entra o sale según la regla de oro.', 'Hoy tiene una sola pieza.'],
  'memoria de la especie': ['El mapa de cómo responden otros cerebros a la misma tarea, usado como punto de partida para una persona nueva.', 'Como saber dónde está el freno en un auto que nunca manejaste.'],
  'prerregistro': ['Escribir el criterio de éxito antes de mirar los datos, y sellarlo con una huella.', 'Como dejar la apuesta en un sobre cerrado antes del partido.'],
  'SHA-256': ['Una huella digital de un texto: si cambia una coma, la huella cambia entera.', 'Sirve para probar que el criterio no se tocó después.'],
  'ráfaga': ['Un momento en que muchas neuronas disparan juntas, como una ola.', 'El "aplauso" de la red.'],
  'organoide': ['Un mini-tejido cerebral crecido en laboratorio a partir de células madre.', 'Del tamaño de una lenteja.'],
  'EEG': ['Electroencefalograma: electrodos en el cuero cabelludo que miden la actividad eléctrica del cerebro.', 'El "gorro con cables".'],
  'SEEG': ['EEG con electrodos dentro del cerebro, en pacientes con epilepsia que lo necesitan para su tratamiento.', 'Mide desde adentro.'],
  'N170': ['Una respuesta del cerebro unos 170 ms después de ver una cara.', 'La "chispa de reconocer una cara".'],
  'P3': ['Una respuesta del cerebro a algo raro o inesperado, unos 300 ms después.', 'El "¡epa!" del cerebro.'],
  'PSTH': ['Gráfico de cuántos disparos hay antes y después de un estímulo, promediando muchas veces.', 'La foto promedio de la respuesta.'],
  'examen': ['Una parte de los datos guardada bajo llave que se abre una sola vez para confirmar.', 'La prueba final que no se puede ensayar.'],
};

export const RECORRIDO = [
  { sala: 'hall', texto: '¡Hola! Soy Pulso. Esto es Pavone Lab: probamos si neuronas reales le sirven a una IA, con reglas fijadas antes de mirar.' },
  { sala: 'licuado', texto: 'Este es el Tablero del Licuado: el equipo de piezas biológicas. Hoy hay una sola adentro, y se ganó el lugar con examen.' },
  { sala: 'mapas', texto: 'La Sala de Mapas: la "memoria de la especie". Con el mapa de otras personas, leemos a alguien nuevo casi sin datos propios.' },
  { sala: 'mesa', texto: 'La Mesa de estimulación: acá se pinchan redes simuladas. Ojo: cuando la regla es inventada, te lo avisamos.' },
  { sala: 'finalspark', texto: 'Organoides vivos de FinalSpark. Como procesador no sirvieron, y lo decimos. Solo mostramos resúmenes.' },
  { sala: 'archivo', texto: 'El Archivo: lo que no funcionó, guardado con orgullo. Y ahí está la Dra. Brandt, que todo lo cuestiona. ¡Preguntales lo que quieras!' },
];

// Base de conocimiento del motor sin internet: palabras clave → respuesta (con fuente). Nunca inventa números.
export const KB = [
  { k: ['memoria', 'especie', 'mapa', 'prior'], r: 'La memoria de la especie es el mapa de cómo responden otros cerebros a la misma tarea. En la N170 (25 personas nuevas), con 10 caras propias el kit llegó a 0,761 de AUC contra 0,664 de la IA normal.', f: 'Examen N170, ERP CORE' },
  { k: ['n170', 'caras', 'autos'], r: 'En la N170 (caras contra autos) el kit confirmó: promedio de 5, 10 y 15 caras propias, +0,017 sobre el mapa solo (17 de 25) y +0,105 sobre la IA normal (22 de 25).', f: 'Examen N170, ERP CORE (Kappenman et al. 2021)' },
  { k: ['p3', 'raro', 'oddball'], r: 'En la P3 de ERP CORE, sin ningún dato propio el mapa dio 0,756 contra 0,663 de la mejor plantilla (+0,094, 21 de 25). Con 10 ensayos propios: 0,750 contra 0,706.', f: 'Examen 1b, ERP CORE' },
  { k: ['seeg', 'pacientes', 'intracraneal', 'epilepsia'], r: 'En SEEG, sin pulsos propios, el mapa de otros pacientes dio 0,764 contra 0,746 de la distancia sola (+0,018), en 8 de 9 pacientes nuevos.', f: 'Confirmación de mapas, SEEG Parmigiani et al. 2022' },
  { k: ['limite', 'límite', 'viaja', 'otro laboratorio', 'ecog'], r: 'El mapa vale dentro de un mismo estudio y una misma tarea. No viajó a otro laboratorio (ni con la misma modalidad), ni a otra tarea de las mismas personas, y en ECoG casi no suma (+0,0009).', f: 'Fases 1a, 1c, otro laboratorio y ECoG' },
  { k: ['licuado', 'módulo', 'modulo', 'entró', 'entro'], r: 'El licuado tiene hoy un solo módulo: la memoria de la especie, confirmado en la N170. Todo lo demás quedó afuera con su motivo.', f: 'Bitácora, tablero del licuado' },
  { k: ['cultivo', 'virtual', 'gemelo', 'simulador'], r: 'El cultivo virtual copia bien cada neurona (+2,13 bits por disparo sobre el azar, 20 de 20), pero la red libre explotaba a 184 Hz. El v4 y el v5 no aprobaron: la IA normal predice mejor a dónde va un estímulo.', f: 'Fases cultivo virtual v1, v4 y v5' },
  { k: ['v5', 'evocado', 'reserva', 'mudo'], r: 'El v5 (gemelo evocado) no confirmó en el sobre de reserva de FS437: ese día el tejido estaba casi mudo, 0,17 eventos por disparo contra 0,91 en desarrollo. De ahí salió la regla 84: mirar la actividad del día antes de gastar un examen.', f: 'Fase cultivo v5' },
  { k: ['finalspark', 'organoide', 'procesador', 'fs437', 'fs369'], r: 'Los organoides de FinalSpark, como procesador, solo copian el estímulo como un cable que falla 30 a 36% de las veces. Lo propio que vimos: un mapa de dónde se los estimuló (69% por episodio en FS369, exploratorio). Los datos son confidenciales.', f: 'Fases FinalSpark (resúmenes)' },
  { k: ['reservorio', 'eco', 'rival'], r: 'Un reservorio es una red artificial al azar que hace eco de lo que recibe. Es uno de los tres rivales obligatorios, junto con el gemelo v0 y una IA normal.', f: 'Reglas de oro' },
  { k: ['regla', 'oro', 'método', 'metodo', 'criterio', 'examen'], r: 'Reglas de oro: criterio fijado antes de mirar, examen guardado que se abre una vez, tres rivales (v0, reservorio, IA normal) y honestidad total: "no sirvió" también es un resultado.', f: 'Reglas del proyecto' },
  { k: ['gusano', 'elegans', 'worm'], r: 'En C. elegans, el par A→B se confirmó en gusanos nuevos (+0,0071, 21 de 25, superó 200 de 200 barajados). La memoria de otros gusanos con mutantes unc-31 dio no concluyente.', f: 'Fases C. elegans' },
  { k: ['regla 84', 'despierto', 'actividad del día'], r: 'Regla 84: la prueba del programa de un examen usa la actividad del día del examen, y antes de gastar un sobre se mira que el tejido responda lo suficiente ese día.', f: 'Lección del cultivo v5' },
  { k: ['próximo', 'proximo', 'siguiente', 'ahora qué', 'que sigue', 'qué sigue'], r: 'Próximos pasos: demo "persona nueva sin calibrar", mapa con covarianza entre personas, mapa SEEG distribuible, y el gemelo evocado en FS369 mirando antes que el tejido esté activo.', f: 'Bitácora, próximo paso' },
];
