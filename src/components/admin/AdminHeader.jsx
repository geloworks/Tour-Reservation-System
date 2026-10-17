function AdminHeader({ section }) {
  return (
    <header className="border-b border-[#e3e9e3] bg-white px-5 py-5 sm:px-8">
      <div className="mx-auto flex max-w-7xl items-center justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[1.8px] text-[#9aa69c]">
            Admin workspace
          </p>
          <h1 className="mt-1 text-2xl font-bold">{section}</h1>
        </div>
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#315b47] text-xs font-bold text-white">
          AD
        </span>
      </div>
    </header>
  );
}

export default AdminHeader;
