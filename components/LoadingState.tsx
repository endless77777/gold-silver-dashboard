export default function LoadingState() {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {[0, 1].map((item) => (
        <div
          className="h-56 animate-pulse rounded-lg border border-slate-200 bg-white p-5 shadow-soft"
          key={item}
        >
          <div className="h-7 w-32 rounded-full bg-slate-200" />
          <div className="mt-8 h-10 w-56 max-w-full rounded bg-slate-200" />
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="h-12 rounded bg-slate-100" />
            <div className="h-12 rounded bg-slate-100" />
            <div className="h-12 rounded bg-slate-100" />
            <div className="h-12 rounded bg-slate-100" />
          </div>
          <span className="sr-only">Loading...</span>
        </div>
      ))}
    </div>
  );
}
