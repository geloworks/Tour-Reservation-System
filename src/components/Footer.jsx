function Footer() {
  return (
    <footer className="border-t border-[#eae7e0]">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-5 px-5 py-7 text-[11px] text-[#81827b] sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-14">
        <a href="#" className="flex items-center gap-2 font-serif text-lg font-semibold text-[#303630]">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#315b47] text-white">
            <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none">
              <path d="M4 17.5c2.5-1.2 4.5-1.2 7 0s4.5 1.2 7 0M4 12c2.5-1.2 4.5-1.2 7 0s4.5 1.2 7 0M8 6.5c1.5-.7 3-.7 4.5 0S15.5 7.2 17 6.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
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
