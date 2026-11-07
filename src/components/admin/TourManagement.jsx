import { useState } from "react";
import AdminPackageWizard from "./AdminPackageWizard.jsx";
import { Modal } from "./AdminShared.jsx";
import { CategoryManager } from "./CategoryManager.jsx";
import { ReviewModeration } from "./ReviewModeration.jsx";
import { TourPackageManagement } from "./TourPackageManagement.jsx";

export function Tours({
  view = "packages",
  packages,
  categories,
  operators,
  onCreatePackage,
  onUpdatePackage,
  onAddCategory,
  onUpdateCategory,
  onSetCategoryActive,
  onReviewPackage,
  onSetPackageArchived,
  reviews,
  reviewReports,
  onSetReviewVisibility,
  onDeleteReview,
  onResolveReviewReport,
  onDeleteTourPackage,
}) {
  const [showCategoryManager, setShowCategoryManager] = useState(false);
  const [showPackageWizard, setShowPackageWizard] = useState(false);
  const [editingPackage, setEditingPackage] = useState(null);
  return (
    <div className="space-y-4">
      {view === "packages" ? (
        <>
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-lg font-semibold">Tour packages</h2>
              <p className="mt-1 text-sm text-[#7b8980]">Create packages and review operator submissions.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowCategoryManager(true)}
                className="rounded-xl border border-[#dfe7df] bg-white px-5 py-3 text-sm font-semibold text-[#315b47] hover:bg-[#f5f8f3]"
              >
                Manage categories
              </button>
              <button
                type="button"
                onClick={() => setShowPackageWizard(true)}
                className="rounded-xl bg-[#315b47] px-5 py-3 text-sm font-semibold text-white hover:bg-[#244936]"
              >
                Create tour package
              </button>
            </div>
          </div>
          <section className="space-y-4">
            <TourPackageManagement
              packages={packages}
              onReview={onReviewPackage}
              onEditTourPackage={setEditingPackage}
              onSetPackageArchived={onSetPackageArchived}
              onDeleteTourPackage={onDeleteTourPackage}
            />
          </section>
        </>
      ) : (
        <section className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Customer reviews & reports</h2>
            <p className="mt-1 text-sm text-[#7b8980]">
              Moderate customer feedback and review reports for tours.
            </p>
          </div>
          <ReviewModeration
            reviews={reviews}
            reports={reviewReports}
            onSetVisibility={onSetReviewVisibility}
            onDeleteReview={onDeleteReview}
            onResolveReport={onResolveReviewReport}
          />
        </section>
      )}
      {view === "packages" && showCategoryManager && (
        <Modal
          title="Manage tour categories"
          zIndexClass="z-[70]"
          onClose={() => setShowCategoryManager(false)}
        >
          <CategoryManager
            categories={categories}
            onAddCategory={onAddCategory}
            onUpdateCategory={onUpdateCategory}
            onSetCategoryActive={onSetCategoryActive}
          />
        </Modal>
      )}
      {view === "packages" && showPackageWizard && (
        <AdminPackageWizard
          categories={categories}
          operators={operators}
          onSave={onCreatePackage}
          onClose={() => setShowPackageWizard(false)}
        />
      )}
      {view === "packages" && editingPackage && (
        <AdminPackageWizard
          key={`admin-edit-${editingPackage.id}`}
          categories={categories}
          operators={operators}
          initialPackage={editingPackage}
          onSave={(packageData) => onUpdatePackage(editingPackage, packageData)}
          onClose={() => setEditingPackage(null)}
        />
      )}
    </div>
  );
}
