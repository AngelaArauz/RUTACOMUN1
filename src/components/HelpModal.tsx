interface HelpModalProps {
  onClose: () => void;
}

const HELP_STEPS = [
  {
    num: 'Paso 1',
    title: 'Prepara las paradas y carreteras',
    text: 'En "Mapa y paradas" ya viene cargada la red de Penonomé. Puedes arrastrar paradas, agregar nuevas o activar y desactivar carreteras reales entre sectores.',
  },
  {
    num: 'Paso 2',
    title: 'Calcula y anima el recorrido',
    text: 'En "Calcular ruta" elige de dónde sale el bus comunitario y qué método usar. Usa Reproducir o Siguiente para ver el recorrido tramo por tramo.',
  },
  {
    num: 'Paso 3',
    title: 'Compara tiempos y complejidad',
    text: 'En "Comparar algoritmos" y "¿Por qué es difícil?" puedes demostrar por qué la Fuerza Bruta crece de forma explosiva y por qué las heurísticas responden al instante.',
  },
  {
    num: 'Paso 4',
    title: 'Imprime la hoja para el conductor',
    text: 'En "Resultados e informe" descarga los datos en CSV o imprime una hoja clara con las paradas numeradas para llevar en el vehículo.',
  },
];

export function HelpModal({ onClose }: HelpModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 bg-[#1F2A24]/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-title"
    >
      <div className="bg-[#FCF9F2] border border-[#D9CDB4] rounded-lg max-w-2xl w-full p-6">
        <div className="flex items-start justify-between gap-4 border-b border-[#D9CDB4] pb-3 mb-4">
          <div>
            <h2 id="help-title" className="text-2xl font-bold text-[#1F2A24]">
              Cómo usar RutaComún
            </h2>
            <p className="text-sm text-[#46524B]">Guía rápida en 4 pasos para conductores y estudiantes</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-md border border-[#D9CDB4] bg-[#F7F1E5] font-semibold hover:bg-[#EDE4D0] whitespace-nowrap shrink-0"
          >
            Cerrar
          </button>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          {HELP_STEPS.map((st) => (
            <div key={st.num} className="border border-[#D9CDB4] rounded-md p-4 bg-[#F7F1E5]">
              <div className="text-xs font-bold text-[#C65D3B] mb-1">{st.num}</div>
              <h3 className="text-lg font-bold mb-1">{st.title}</h3>
              <p className="text-sm text-[#2F3B34]">{st.text}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
