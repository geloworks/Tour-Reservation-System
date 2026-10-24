import { auth } from "../../services/firebase/firebase.js";
import { Link } from "react-router-dom";
import AnalyticsOutlinedIcon from "@mui/icons-material/AnalyticsOutlined";
import BookOnlineOutlinedIcon from "@mui/icons-material/BookOnlineOutlined";
import CalendarMonthOutlinedIcon from "@mui/icons-material/CalendarMonthOutlined";
import DashboardOutlinedIcon from "@mui/icons-material/DashboardOutlined";
import HomeOutlinedIcon from "@mui/icons-material/HomeOutlined";
import MailOutlineIcon from "@mui/icons-material/MailOutlined";
import LogoutIcon from "@mui/icons-material/Logout";
import MapOutlinedIcon from "@mui/icons-material/MapOutlined";
import PeopleOutlineIcon from "@mui/icons-material/PeopleOutlineOutlined";
import SupportAgentOutlinedIcon from "@mui/icons-material/SupportAgentOutlined";
import logo from "../../assets/logo-128.jpg";

const sectionRoutes = {
  Dashboard: "dashboard",
  "Tour Management": "tour-management",
  "User Management": "user-management",
  "Operator Management": "operator-management",
  Bookings: "bookings",
  "Schedule Oversight": "schedule-oversight",
  "Cancellation & Refunds": "cancellation-refunds",
  Messages: "messages",
  "Sales & Earnings": "sales-earnings",
};

const sectionIcons = {
  Dashboard: DashboardOutlinedIcon,
  "Tour Management": MapOutlinedIcon,
  "User Management": PeopleOutlineIcon,
  "Operator Management": SupportAgentOutlinedIcon,
  Bookings: BookOnlineOutlinedIcon,
  "Schedule Oversight": CalendarMonthOutlinedIcon,
  "Cancellation & Refunds": BookOnlineOutlinedIcon,
  Messages: MailOutlineIcon,
  "Sales & Earnings": AnalyticsOutlinedIcon,
};

function AdminSidebar({ sections, activeSection, onLogout }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 flex w-20 flex-col border-r border-[#e3e9e3] bg-white md:w-64">
      <div className="shrink-0 flex items-center justify-center gap-3 px-3 py-7 md:justify-start md:px-7">
        <img src={logo} alt="" className="h-9 w-9 rounded-xl object-cover" />
        <span className="hidden font-serif text-2xl font-semibold md:inline">
          elsewhere
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain scrollbar-none [&::-webkit-scrollbar]:hidden">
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
          {sections.map((item) => (
            <Link
              key={item}
              to={`/admin/${sectionRoutes[item]}`}
              aria-label={item}
              aria-current={activeSection === item ? "page" : undefined}
              className={`flex w-full items-center justify-center gap-3 rounded-xl px-2 py-3 text-sm font-medium transition md:justify-start md:px-4 ${activeSection === item ? "bg-[#315b47] text-white shadow-sm" : "text-[#718078] hover:bg-[#edf5ee] hover:text-[#315b47]"}`}
            >
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold ${activeSection === item ? "bg-white/15" : "bg-[#f0f4ef]"}`}
              >
                {(() => {
                  const SectionIcon = sectionIcons[item];
                  return <SectionIcon sx={{ fontSize: 17 }} aria-hidden="true" />;
                })()}
              </span>
              <span className="hidden md:inline">{item}</span>
            </Link>
          ))}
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
