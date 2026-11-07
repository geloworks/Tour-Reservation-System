import { Tours } from "../../components/admin/AdminContent.jsx";
import { isOperatorRole } from "../../utils/adminUtils.js";

function AdminTourManagementPage({
  view,
  data,
  onCreatePackage,
  onUpdatePackage,
  onAddCategory,
  onUpdateCategory,
  onSetCategoryActive,
  onReviewPackage,
  onSetPackageArchived,
  onSetReviewVisibility,
  onDeleteReview,
  onResolveReviewReport,
  onDeleteTourPackage,
}) {
  const operators = data.users.filter(
    (user) =>
      isOperatorRole(user.role) &&
      user.status !== "Archived" &&
      user.status !== "Suspended",
  );

  return (
    <Tours
      view={view}
      packages={data.tourPackages}
      categories={data.categories}
      operators={operators}
      onCreatePackage={onCreatePackage}
      onUpdatePackage={onUpdatePackage}
      onAddCategory={onAddCategory}
      onUpdateCategory={onUpdateCategory}
      onSetCategoryActive={onSetCategoryActive}
      onReviewPackage={onReviewPackage}
      onSetPackageArchived={onSetPackageArchived}
      reviews={data.reviews}
      reviewReports={data.reviewReports}
      onSetReviewVisibility={onSetReviewVisibility}
      onDeleteReview={onDeleteReview}
      onResolveReviewReport={onResolveReviewReport}
      onDeleteTourPackage={onDeleteTourPackage}
    />
  );
}

export default AdminTourManagementPage;
