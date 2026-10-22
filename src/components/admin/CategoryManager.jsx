import { useState } from "react";
import { Empty } from "./AdminShared.jsx";
import { getCategoryLabel } from "../../utils/categoryUtils.js";
import ConfirmActionModal from "../common/ConfirmActionModal.jsx";

export function CategoryManager({
  categories,
  onAddCategory,
  onUpdateCategory,
  onSetCategoryActive,
}) {
  const [newCategoryName, setNewCategoryName] = useState("");
  const [categoryNames, setCategoryNames] = useState(() =>
    Object.fromEntries(
      categories.map((category) => [category.id, getCategoryLabel(category)]),
    ),
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [pendingCategoryDeactivation, setPendingCategoryDeactivation] = useState(null);

  function hasDuplicate(name, excludedId) {
    const normalizedName = name.trim().toLocaleLowerCase();
    return categories.some(
      (category) =>
        category.id !== excludedId
        && getCategoryLabel(category).toLocaleLowerCase() === normalizedName,
    );
  }

  async function addCategory(event) {
    event.preventDefault();
    const name = newCategoryName.trim();
    if (!name) {
      setError("Enter a category name.");
      return;
    }
    if (hasDuplicate(name)) {
      setError("A category with this name already exists.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (await onAddCategory(name)) setNewCategoryName("");
      else setError("Unable to add this category. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function saveCategory(category) {
    const name = String(categoryNames[category.id] || "").trim();
    if (!name) {
      setError("Category names cannot be empty.");
      return;
    }
    if (hasDuplicate(name, category.id)) {
      setError("A category with this name already exists.");
      return;
    }
    if (name === getCategoryLabel(category)) return;
    setSaving(true);
    setError("");
    try {
      if (await onUpdateCategory(category, name)) {
        setCategoryNames((current) => ({ ...current, [category.id]: name }));
      } else {
        setError("Unable to rename this category. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function toggleCategory(category) {
    setSaving(true);
    setError("");
    let updated = false;
    try {
      updated = await onSetCategoryActive(category, category.active === false);
      if (!updated) {
        setError("Unable to update this category. Please try again.");
      }
    } finally {
      setSaving(false);
    }
    return updated;
  }

  return (
    <div className="mt-5 space-y-5">
      <p className="text-sm leading-6 text-[#718078]">
        Deactivate categories to remove them from new tour selections. Existing
        tours keep their category.
      </p>
      <form onSubmit={addCategory} className="flex flex-col gap-2 sm:flex-row">
        <input
          value={newCategoryName}
          onChange={(event) => {
            setNewCategoryName(event.target.value);
            setError("");
          }}
          maxLength={60}
          placeholder="New category name"
          aria-label="New category name"
          className="min-w-0 flex-1 rounded-lg border border-[#e1e7e1] bg-white px-3 py-2.5 text-sm"
        />
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-[#315b47] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
        >
          Add category
        </button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-[#a24a43]">
          {error}
        </p>
      )}
      <div className="max-h-[45vh] space-y-2 overflow-y-auto">
        {categories.length ? categories.map((category) => {
          const categoryName = getCategoryLabel(category);
          const isActive = category.active !== false;
          return (
            <div
              key={category.id}
              className="flex flex-col gap-2 rounded-xl border border-[#e3e9e3] bg-white p-3 sm:flex-row sm:items-center"
            >
              <input
                value={categoryNames[category.id] ?? categoryName}
                onChange={(event) => {
                  setCategoryNames((current) => ({
                    ...current,
                    [category.id]: event.target.value,
                  }));
                  setError("");
                }}
                maxLength={60}
                aria-label={`Rename ${categoryName}`}
                disabled={!isActive || saving}
                className="min-w-0 flex-1 rounded-lg border border-[#e1e7e1] px-3 py-2 text-sm disabled:bg-[#f5f6f4] disabled:text-[#879289]"
              />
              <span className={`text-xs font-semibold ${isActive ? "text-[#315b47]" : "text-[#879289]"}`}>
                {isActive ? "Active" : "Inactive"}
              </span>
              {isActive && (
                <button
                  type="button"
                  onClick={() => saveCategory(category)}
                  disabled={saving || String(categoryNames[category.id] ?? categoryName).trim() === categoryName}
                  className="rounded-lg bg-[#edf5ee] px-3 py-2 text-xs font-semibold text-[#315b47] disabled:opacity-50"
                >
                  Save name
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (isActive) setPendingCategoryDeactivation(category);
                  else toggleCategory(category);
                }}
                disabled={saving}
                className={`rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50 ${
                  isActive
                    ? "bg-[#fff1ef] text-[#a24a43]"
                    : "bg-[#edf5ee] text-[#315b47]"
                }`}
              >
                {isActive ? "Deactivate" : "Reactivate"}
              </button>
            </div>
          );
        }) : (
          <Empty message="No categories yet. Add one above." />
        )}
      </div>
      {pendingCategoryDeactivation && (
        <ConfirmActionModal
          eyebrow="Deactivate category"
          title="Deactivate this category?"
          message={`“${getCategoryLabel(pendingCategoryDeactivation)}” will be removed from new tour selections. Existing tours will keep their category.`}
          actionLabel="Deactivate"
          isDestructive
          isSubmitting={saving}
          onCancel={() => setPendingCategoryDeactivation(null)}
          onConfirm={async () => {
            if (await toggleCategory(pendingCategoryDeactivation)) {
              setPendingCategoryDeactivation(null);
            }
          }}
        />
      )}
    </div>
  );
}
