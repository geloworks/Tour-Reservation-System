function WorkspaceHeader({ section, workspace }) {
  return (
    <header className="border-b border-[#e3e9e3] bg-white px-5 py-5 sm:px-8">
      <div className="mx-auto max-w-7xl">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[1.8px] text-[#9aa69c]">
            {workspace} workspace
          </p>
          <h1 className="mt-1 text-2xl font-bold">{section}</h1>
        </div>
      </div>
    </header>
  );
}

export default WorkspaceHeader;
