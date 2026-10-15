import { useState } from 'react'
import Icon from './Icon.jsx'

function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  function closeMenu() {
    setMobileMenuOpen(false)
  }

  return (
    <header className="relative z-20 border-b border-[#eae7e0]">
      <div className="mx-auto flex h-[76px] max-w-[1440px] items-center justify-between px-5 sm:px-8 lg:px-14">
        <a href="#" aria-label="Elsewhere home" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#315b47] text-white">
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path d="M4 17.5c2.5-1.2 4.5-1.2 7 0s4.5 1.2 7 0M4 12c2.5-1.2 4.5-1.2 7 0s4.5 1.2 7 0M8 6.5c1.5-.7 3-.7 4.5 0S15.5 7.2 17 6.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
          </span>
          <span className="font-serif text-[25px] font-semibold tracking-[-1.1px]">elsewhere</span>
        </a>

        <nav className="hidden items-center gap-9 text-[13px] font-medium text-[#565a53] md:flex">
          <a href="#experiences" className="transition hover:text-[#315b47]">Find a trip</a>
          <a href="#how-it-works" className="transition hover:text-[#315b47]">How it works</a>
          <a href="#our-story" className="transition hover:text-[#315b47]">Our story</a>
        </nav>

        <div className="hidden items-center gap-6 md:flex">
          <a href="#experiences" className="text-[13px] font-medium text-[#565a53] transition hover:text-[#315b47]">Become a host</a>
          <a href="#experiences" className="rounded-full bg-[#315b47] px-5 py-3 text-[13px] font-semibold text-white transition hover:bg-[#244936]">Explore trips</a>
        </div>

        <button
          type="button"
          aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={mobileMenuOpen}
          onClick={() => setMobileMenuOpen((open) => !open)}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e7e4dc] md:hidden"
        >
          <Icon name={mobileMenuOpen ? 'close' : 'menu'} />
        </button>
      </div>
      {mobileMenuOpen && (
        <nav className="absolute left-0 right-0 top-full flex flex-col gap-5 border-b border-[#eae7e0] bg-[#fcfaf6] px-6 py-6 text-sm font-medium shadow-lg md:hidden">
          <a href="#experiences" onClick={closeMenu}>Find a trip</a>
          <a href="#how-it-works" onClick={closeMenu}>How it works</a>
          <a href="#our-story" onClick={closeMenu}>Our story</a>
          <a href="#experiences" onClick={closeMenu}>Become a host</a>
        </nav>
      )}
    </header>
  )
}

export default Navbar
