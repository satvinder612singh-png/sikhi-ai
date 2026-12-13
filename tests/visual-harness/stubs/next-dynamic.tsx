import React from "react";
export default function dynamic(loader: () => Promise<any>) {
  const L = React.lazy(async () => { const m = await loader(); return { default: typeof m === "function" ? m : (m.default ?? Object.values(m)[0]) }; });
  return function Dyn(props: any) { return <React.Suspense fallback={null}><L {...props} /></React.Suspense>; };
}
