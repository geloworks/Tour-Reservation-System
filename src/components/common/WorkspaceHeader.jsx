function WorkspaceHeader({ section, workspace }) {
  return (
    <header className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-5 py-5 sm:px-8">
      <div className="mx-auto max-w-7xl">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
            {workspace} workspace
          </p>
          <h1 className="mt-1 font-serif text-[28px] leading-none text-[var(--text-primary)]">{section}</h1>
        </div>
      </div>
    </header>
  );
}

export default WorkspaceHeader;
