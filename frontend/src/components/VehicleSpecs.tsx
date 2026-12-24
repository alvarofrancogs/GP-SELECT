/** `lang` marks a row written in another language than the page (the Admin's Spanish custom specifications). */
export function VehicleSpecs({ rows }: { rows: { label: string; value: string | null; lang?: string }[] }) {
  return <dl className="vehicle-specs type-ui">{rows.filter((row) => row.value !== null && row.value !== '').map((row, index) =>
    <div key={`${row.label}-${index}`} lang={row.lang}><dt>{row.label}</dt><dd className="type-numeric">{row.value}</dd></div>,
  )}</dl>;
}

/** A car's name in a heading. A short hyphenated make stays in one piece (balanced lines split «Mercedes-Benz»);
    anything longer must stay free to break. */
export function CarName({ make, model }: { make: string; model: string }) {
  return <>{make.includes('-') && make.length <= 16 ? <span className="car-name__word">{make}</span> : make} {model}</>;
}
