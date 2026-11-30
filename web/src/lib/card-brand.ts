/** Stripe gives brands in lowercase, such as "visa" or "mastercard". */
export function cardBrand(brand: string): string {
	return brand.charAt(0).toUpperCase() + brand.slice(1);
}
