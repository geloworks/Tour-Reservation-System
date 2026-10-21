import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import CalendarTodayOutlinedIcon from "@mui/icons-material/CalendarTodayOutlined";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import FavoriteBorderRoundedIcon from "@mui/icons-material/FavoriteBorderRounded";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import MenuRoundedIcon from "@mui/icons-material/MenuRounded";
import NotificationsNoneOutlinedIcon from "@mui/icons-material/NotificationsNoneOutlined";
import NorthEastRoundedIcon from "@mui/icons-material/NorthEastRounded";
import PeopleAltOutlinedIcon from "@mui/icons-material/PeopleAltOutlined";
import PlaceOutlinedIcon from "@mui/icons-material/PlaceOutlined";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import StarRoundedIcon from "@mui/icons-material/StarRounded";

const icons = {
  arrow: NorthEastRoundedIcon,
  arrowRight: ArrowForwardRoundedIcon,
  calendar: CalendarTodayOutlinedIcon,
  close: CloseRoundedIcon,
  heart: FavoriteBorderRoundedIcon,
  chevronDown: KeyboardArrowDownRoundedIcon,
  menu: MenuRoundedIcon,
  notifications: NotificationsNoneOutlinedIcon,
  people: PeopleAltOutlinedIcon,
  pin: PlaceOutlinedIcon,
  search: SearchRoundedIcon,
  star: StarRoundedIcon,
};

function Icon({ name, size = 20, className = "" }) {
  const IconComponent = icons[name];
  if (!IconComponent) return null;

  return (
    <IconComponent
      aria-hidden="true"
      className={className}
      sx={{ fontSize: size }}
    />
  );
}

export default Icon;
