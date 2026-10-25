export function calculatePackageTotal(tourPackage, adults, children = 0) {
  const adultCount = Number(adults);
  const childCount = Number(children);
  if (!Number.isFinite(adultCount) || !Number.isFinite(childCount)) return 0;

  if (!Number.isFinite(Number(tourPackage.adultPrice))) {
    return Math.max(0, Number(tourPackage.price || 0) * (adultCount + childCount));
  }

  const childPrice = Number.isFinite(Number(tourPackage.childPrice))
    ? Number(tourPackage.childPrice)
    : Number(tourPackage.adultPrice);
  const travelerCount = adultCount + childCount;
  const subtotal =
    Number(tourPackage.adultPrice) * adultCount
    + childPrice * childCount
    + (tourPackage.fees || []).reduce(
      (total, fee) => total + Number(fee.amount || 0),
      0,
    ) * travelerCount;
  const discount = Number(tourPackage.discount?.value || 0);
  const total =
    tourPackage.discount?.type === "percent"
      ? subtotal * (1 - Math.min(Math.max(discount, 0), 100) / 100)
      : subtotal - discount;
  return Math.max(0, total);
}

export function getPackageStartingPrice(tourPackage) {
  return calculatePackageTotal(
    tourPackage,
    1,
    Number.isFinite(Number(tourPackage.adultPrice)) ? 0 : 0,
  );
}

export function getPackageStartingPriceBeforeDiscount(tourPackage) {
  return getPackageStartingPrice({
    ...tourPackage,
    discount: {
      ...tourPackage.discount,
      value: 0,
    },
  });
}
