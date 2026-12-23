import { useState } from "react";
import { auth } from "../../services/firebase/firebase.js";
import { Link } from "react-router-dom";
import AnalyticsOutlinedIcon from "@mui/icons-material/AnalyticsOutlined";
import BookOnlineOutlinedIcon from "@mui/icons-material/BookOnlineOutlined";
import CalendarMonthOutlinedIcon from "@mui/icons-material/CalendarMonthOutlined";
import DashboardOutlinedIcon from "@mui/icons-material/DashboardOutlined";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import HomeOutlinedIcon from "@mui/icons-material/HomeOutlined";
import MailOutlineIcon from "@mui/icons-material/MailOutlined";
import LogoutIcon from "@mui/icons-material/Logout";
import MapOutlinedIcon from "@mui/icons-material/MapOutlined";
import PeopleOutlineIcon from "@mui/icons-material/PeopleOutlineOutlined";
import RateReviewOutlinedIcon from "@mui/icons-material/RateReviewOutlined";
import SupportAgentOutlinedIcon from "@mui/icons-material/SupportAgentOutlined";
import BrandMark from "../common/BrandMark.jsx";

const sectionRoutes = {
  Dashboard: "dashboard",
  "Tour Packages": "tour-packages",
  Reviews: "reviews",
  "User Management": "user-management",
  Operators: "operators",
  "Host Applications": "host-applications",
  Bookings: "bookings",
  "Schedule Oversight": "schedule-oversight",
  "Cancellations & Refunds": "cancellation-refunds",
  Messages: "messages",
  "Sales & Earnings": "sales-earnings",
};

const navigationGroups = {
  "Tour Management": ["Tour Packages", "Reviews"],
  "Operator Management": ["Operators", "Host Applications"],
  "Booking Operations": [
    "Bookings",
    "Schedule Oversight",
    "Cancellations & Refunds",
  ],
};

const sectionIcons = {
  Dashboard: DashboardOutlinedIcon,
  "Tour Management": MapOutlinedIcon,
  "Tour Packages": MapOutlinedIcon,
  Reviews: RateReviewOutlinedIcon,
  "User Management": PeopleOutlineIcon,
  "Operator Management": SupportAgentOutlinedIcon,
  Operators: SupportAgentOutlinedIcon,
  "Host Applications": SupportAgentOutlinedIcon,
  Bookings: BookOnlineOutlinedIcon,
  "Schedule Oversight": CalendarMonthOutlinedIcon,
  "Cancellations & Refunds": BookOnlineOutlinedIcon,
  "Booking Operations": BookOnlineOutlinedIcon,
  Messages: MailOutlineIcon,
  "Sales & Earnings": AnalyticsOutlinedIcon,
};

function AdminSidebar({
  sections,
  activeSection,
  pendingOperatorApplicationsCount = 0,
  pendingTourPackagesCount = 0,
  pendingBookingRequestsCount = 0,
  pendingDepartureChangeRequestsCount = 0,
  pendingCancellationRequestsCount = 0,
  onLogout,
}) {
  const [expandedGroups, setExpandedGroups] = useState({});

  function renderSectionLink(item, nested = false) {
    const SectionIcon = sectionIcons[item];
    const isActive = activeSection === item;
    const pendingCountBySection = {
      "Host Applications": pendingOperatorApplicationsCount,
      "Tour Packages": pendingTourPackagesCount,
      Bookings: pendingBookingRequestsCount,
      "Schedule Oversight": pendingDepartureChangeRequestsCount,
      "Cancellations & Refunds": pendingCancellationRequestsCount,
    };
    const pendingCount = pendingCountBySection[item] || 0;
    return (
      <Link
        key={item}
        to={`/admin/${sectionRoutes[item]}`}
        aria-label={pendingCount
          ? `${item}, ${pendingCount} pending`
          : item}
        aria-current={isActive ? "page" : undefined}
        className={`flex w-full items-center justify-center gap-3 rounded-xl text-sm font-medium transition md:justify-start ${nested ? "py-2 pl-3 pr-2 md:py-2 md:pl-11 md:pr-3" : "px-2 py-3 md:px-4"} ${isActive ? "bg-[#315b47] text-white shadow-sm" : "text-[#718078] hover:bg-[#edf5ee] hover:text-[#315b47]"}`}
      >
        <span className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${isActive ? "bg-white/15" : "bg-[#f0f4ef]"}`}>
          <SectionIcon sx={{ fontSize: 17 }} aria-hidden="true" />
          {nested && pendingCount > 0 && (
            <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#a24a43] px-1 text-[10px] font-bold leading-none text-white md:hidden">
              {pendingCount > 99
                ? "99+"
                : pendingCount}
            </span>
          )}
        </span>
        <span className="hidden min-w-0 flex-1 truncate md:inline">{item}</span>
        {nested && pendingCount > 0 && (
          <span className="hidden rounded-full bg-[#a24a43] px-2 py-0.5 text-[10px] font-bold leading-none text-white md:inline">
            {pendingCount}
          </span>
        )}
      </Link>
    );
  }

  return (
    <aside className="fixed inset-y-0 left-0 z-30 flex w-20 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] md:w-64">
      <div className="shrink-0 flex items-center justify-center gap-3 px-3 py-7 md:justify-start md:px-7">
        <BrandMark className="h-9 w-9 shrink-0" />
        <span className="hidden font-serif text-2xl font-semibold md:inline">
          elsewhere
        </span>
      </div>
      <div className="sidebar-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <nav aria-label="Homepage navigation" className="px-3 pb-4">
          <Link
            to="/"
            aria-label="Go to homepage"
            className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#edf5ee] px-2 py-3 text-sm font-semibold text-[#315b47] transition hover:bg-[#dfeee1] md:justify-start md:px-4"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white">
              <HomeOutlinedIcon sx={{ fontSize: 17 }} aria-hidden="true" />
            </span>
            <span className="hidden md:inline">Go to homepage</span>
          </Link>
        </nav>
        <p className="hidden px-7 pb-3 text-[10px] font-bold uppercase tracking-[2px] text-[#9aa69c] md:block">
          Admin menu
        </p>
        <nav className="space-y-1 px-3 pb-4">
          {sections.map((item) => {
            const children = navigationGroups[item];
            if (!children) return renderSectionLink(item);

            const isActiveGroup = children.includes(activeSection);
            const isExpanded = expandedGroups[item] ?? isActiveGroup;
            const GroupIcon = sectionIcons[item];
            const groupPendingCount =
              item === "Operator Management"
                ? pendingOperatorApplicationsCount
                : item === "Tour Management"
                  ? pendingTourPackagesCount
                : item === "Booking Operations"
                  ? pendingBookingRequestsCount
                    + pendingDepartureChangeRequestsCount
                    + pendingCancellationRequestsCount
                  : 0;
            return (
              <div key={item}>
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  aria-label={groupPendingCount
                    ? `${item}, ${groupPendingCount} pending items`
                    : item}
                  onClick={() =>
                    setExpandedGroups((current) => ({
                      ...current,
                      [item]: !isExpanded,
                    }))
                  }
                  className={`flex w-full items-center justify-center gap-3 rounded-xl px-2 py-3 text-sm font-medium transition md:justify-start md:px-4 ${isActiveGroup ? "bg-[#315b47] text-white shadow-sm" : "text-[#718078] hover:bg-[#edf5ee] hover:text-[#315b47]"}`}
                >
                  <span className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${isActiveGroup ? "bg-white/15" : "bg-[#f0f4ef]"}`}>
                    <GroupIcon sx={{ fontSize: 17 }} aria-hidden="true" />
                    {groupPendingCount > 0 && (
                      <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#a24a43] px-1 text-[10px] font-bold leading-none text-white md:hidden">
                        {groupPendingCount > 99 ? "99+" : groupPendingCount}
                      </span>
                    )}
                  </span>
                  <span className="hidden min-w-0 flex-1 text-left md:inline">{item}</span>
                  {groupPendingCount > 0 && (
                    <span className="hidden rounded-full bg-[#a24a43] px-2 py-0.5 text-[10px] font-bold leading-none text-white md:inline">
                      {groupPendingCount}
                    </span>
                  )}
                  <ExpandMoreRoundedIcon
                    sx={{ fontSize: 18 }}
                    className={`hidden transition-transform md:inline ${isExpanded ? "rotate-180" : ""}`}
                    aria-hidden="true"
                  />
                </button>
                {isExpanded && (
                  <div className="mt-1 space-y-1">
                    {children.map((child) => renderSectionLink(child, true))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </div>
      <div className="shrink-0 border-t border-[#e3e9e3] p-4 text-center md:text-left">
        <p className="hidden truncate text-[11px] text-[#879289] md:block">
          {auth.currentUser?.email}
        </p>
        <button
          type="button"
          onClick={onLogout}
          className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#718078] hover:text-[#315b47]"
        >
          <LogoutIcon sx={{ fontSize: 16 }} aria-hidden="true" />
          <span className="hidden md:inline">Log out</span>
        </button>
      </div>
    </aside>
  );
}

export default AdminSidebar;
