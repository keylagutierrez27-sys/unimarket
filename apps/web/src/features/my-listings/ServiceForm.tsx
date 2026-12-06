export function ServiceForm({
  modality,
  pricingMode,
  onModality,
  onPricing,
}: {
  modality: string;
  pricingMode: string;
  onModality(value: string): void;
  onPricing(value: 'FIXED' | 'QUOTE'): void;
}) {
  return (
    <>
      <label>
        Modalidad
        <select value={modality} onChange={(e) => onModality(e.target.value)} required>
          <option value="IN_PERSON">Presencial</option>
          <option value="ONLINE">Virtual</option>
          <option value="BOTH">Presencial y virtual</option>
        </select>
      </label>
      <fieldset>
        <legend>Forma de precio</legend>
        <div className="radio-row">
          <label>
            <input
              type="radio"
              name="pricingMode"
              value="FIXED"
              checked={pricingMode === 'FIXED'}
              onChange={() => onPricing('FIXED')}
            />{' '}
            Precio fijo
          </label>
          <label>
            <input
              type="radio"
              name="pricingMode"
              value="QUOTE"
              checked={pricingMode === 'QUOTE'}
              onChange={() => onPricing('QUOTE')}
            />{' '}
            Por cotización
          </label>
        </div>
      </fieldset>
    </>
  );
}
