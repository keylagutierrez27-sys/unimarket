export function ProductForm({
  condition,
  onChange,
}: {
  condition: string;
  onChange(value: string): void;
}) {
  return (
    <label>
      Estado de conservación
      <select value={condition} onChange={(e) => onChange(e.target.value)} required>
        <option value="LIKE_NEW">Como nuevo</option>
        <option value="GOOD">Buen estado</option>
        <option value="FAIR">Con detalles</option>
      </select>
    </label>
  );
}
