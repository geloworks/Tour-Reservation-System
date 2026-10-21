export function getCategoryLabel(category) {
  return String(
    category.name
    || category.label
    || category.title
    || category.categoryName
    || category.category
    || "",
  ).trim();
}
