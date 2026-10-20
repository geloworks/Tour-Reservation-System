import ArrowOutwardIcon from "@mui/icons-material/ArrowOutward";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import CalendarMonthOutlinedIcon from "@mui/icons-material/CalendarMonthOutlined";
import CloseIcon from "@mui/icons-material/Close";
import FavoriteBorderIcon from "@mui/icons-material/FavoriteBorder";
import LocationOnOutlinedIcon from "@mui/icons-material/LocationOnOutlined";
import MenuIcon from "@mui/icons-material/Menu";
import PeopleOutlineIcon from "@mui/icons-material/PeopleOutlineOutlined";
import SearchIcon from "@mui/icons-material/Search";
import StarIcon from "@mui/icons-material/Star";

const icons = {
  arrow: ArrowOutwardIcon,
  arrowRight: ArrowForwardIcon,
  search: SearchIcon,
  pin: LocationOnOutlinedIcon,
  calendar: CalendarMonthOutlinedIcon,
  people: PeopleOutlineIcon,
  heart: FavoriteBorderIcon,
  star: StarIcon,
  menu: MenuIcon,
  close: CloseIcon,
};

function Icon({ name, size = 20, className = "" }) {
  const Component = icons[name];
  if (!Component) return null;
  return (
    <Component
      className={className}
      sx={{ fontSize: size }}
    />
  );
}

export default Icon;
