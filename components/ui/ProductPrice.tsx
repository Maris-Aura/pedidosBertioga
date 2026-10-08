import { formatCurrency } from "@/lib/format";
import {
  productDiscountPercentLabel,
  productHasDiscount,
  productListPrice,
  productSellingPrice,
  type ProductDiscountFields,
} from "@/lib/product-discount";

export function ProductPrice({
  product,
  className = "",
  size = "sm",
}: {
  product: ProductDiscountFields;
  className?: string;
  size?: "sm" | "lg";
}) {
  const sale = productSellingPrice(product);
  const saleClass = size === "lg" ? "text-2xl font-black" : "font-semibold";
  if (!productHasDiscount(product)) {
    return <span className={`${saleClass} ${className}`}>{formatCurrency(sale)}</span>;
  }
  const badge = productDiscountPercentLabel(product);
  return (
    <span className={`inline-flex flex-wrap items-center gap-x-1.5 gap-y-1 ${className}`}>
      <span
        className={`text-gray-400 line-through font-medium ${
          size === "lg" ? "text-sm" : "text-[0.8em]"
        }`}
      >
        {formatCurrency(productListPrice(product))}
      </span>
      <span className={`${saleClass} text-emerald-700`}>{formatCurrency(sale)}</span>
      {badge ? (
        <span className="inline-flex items-center rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-black leading-none text-white">
          {badge}
        </span>
      ) : null}
    </span>
  );
}
