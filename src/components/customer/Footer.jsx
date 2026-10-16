import WavesIcon from '@mui/icons-material/Waves'

function Footer() {
  return (
    <footer className="border-t border-[#eae7e0]">
      <div className="mx-auto flex max-w-360 flex-col gap-5 px-5 py-7 text-[11px] text-[#81827b] sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-14">
        <a href="#" className="flex items-center gap-2 font-serif text-lg font-semibold text-[#303630]">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#315b47] text-white">
            <WavesIcon aria-hidden="true" sx={{ fontSize: 18 }} />
          </span>
          elsewhere
        </a>
        <span>Small trips. Big feelings. © 2025 elsewhere.</span>
        <div className="flex gap-5 font-medium text-[#60635d]">
          <a href="#our-story" className="hover:text-[#315b47]">Instagram</a>
          <a href="#our-story" className="hover:text-[#315b47]">Contact</a>
          <a href="#our-story" className="hover:text-[#315b47]">Terms</a>
        </div>
      </div>
    </footer>
  )
}

export default Footer
