import { Tours } from "../../components/admin/AdminContent.jsx";
import { isOperatorRole } from "../../utils/adminUtils.js";

function AdminTourManagementPage({
  data,
  onCreatePackage,
  onAddCategory,
  onUpdateCategory,
  onSetCategoryActive,
  onReviewPackage,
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
      packages={data.tourPackages}
      categories={data.categories}
      operators={operators}
      onCreatePackage={onCreatePackage}
      onAddCategory={onAddCategory}
      onUpdateCategory={onUpdateCategory}
      onSetCategoryActive={onSetCategoryActive}
      onReviewPackage={onReviewPackage}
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
