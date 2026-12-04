import { maxLotPrice } from './ledger';

export default function LotPriceFields({ publishedProps, minimumProps }) {
  return <div className="form-pair">
    <label>Precio publicado por pieza<input name="publishedPrice" required type="number" min=".01"
      max={maxLotPrice / 100} step=".01" inputMode="decimal" {...publishedProps} /></label>
    <label>Precio mínimo de venta por pieza<input name="minimumSalePrice" type="number" min=".01"
      max={maxLotPrice / 100} step=".01" inputMode="decimal" placeholder="Opcional" {...minimumProps} /></label>
  </div>;
}
