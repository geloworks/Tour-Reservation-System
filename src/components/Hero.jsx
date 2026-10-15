import Icon from './Icon.jsx'

function Hero() {
  return (
    <section className="mx-auto grid max-w-[1440px] items-center gap-9 px-5 pb-16 pt-10 sm:px-8 sm:pt-14 lg:grid-cols-[0.88fr_1.12fr] lg:gap-10 lg:px-14 lg:pb-24 lg:pt-[72px]">
      <div className="relative z-10 pb-1 lg:pb-8">
        <div className="mb-6 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[2px] text-[#53765d]">
          <span className="h-px w-7 bg-[#53765d]" />
          Good trips, good people
        </div>
        <h1 className="max-w-[610px] font-serif text-[clamp(3.5rem,8vw,6.3rem)] leading-[0.96] tracking-[-0.065em] text-[#20231f]">
          Go a little
          <br />
          <span className="text-[#66856a] italic">elsewhere.</span>
        </h1>
        <p className="mt-6 max-w-[435px] text-[15px] leading-7 text-[#74766f] sm:text-base">
          Thoughtful little trips, hosted by people who know a place by heart. Find the kind of Italy you didn&apos;t know you were looking for.
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3 text-[12px] font-medium text-[#52564f]">
          <span className="flex items-center gap-2"><span className="text-[#c49555]">✳</span> Small groups, always</span>
          <span className="flex items-center gap-2"><span className="text-[#c49555]">✳</span> Local hosts</span>
        </div>
      </div>

      <div className="relative min-h-[360px] sm:min-h-[470px] lg:min-h-[540px]">
        <img
          src="https://images.unsplash.com/photo-1516483638261-f4dbaf036963?auto=format&fit=crop&w=1800&q=90"
          alt="A sunlit village in the Italian countryside"
          className="absolute inset-0 h-full w-full rounded-[5px] object-cover"
        />
        <div className="absolute inset-0 rounded-[5px] bg-gradient-to-t from-black/40 via-transparent to-black/5" />
        <div className="absolute left-5 top-5 flex items-center gap-2 rounded-full bg-[#fcfaf6]/95 px-3.5 py-2 text-[11px] font-semibold text-[#394d3d] shadow-sm sm:left-7 sm:top-7">
          <span className="h-1.5 w-1.5 rounded-full bg-[#6a916e]" />
          The slow way is the good way
        </div>
        <div className="absolute bottom-6 left-6 right-6 flex items-end justify-between text-white sm:bottom-8 sm:left-8 sm:right-8">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[2px] text-white/75">A softer kind of summer</div>
            <div className="mt-1 font-serif text-3xl tracking-[-0.7px] sm:text-4xl">Meet us in Tuscany</div>
          </div>
          <a href="#experiences" aria-label="Discover Tuscany trips" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-[#315b47] transition hover:scale-105">
            <Icon name="arrow" />
          </a>
        </div>
      </div>
    </section>
  )
}

export default Hero
