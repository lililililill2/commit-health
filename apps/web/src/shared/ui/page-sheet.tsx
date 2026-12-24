/**
 * One big frosted sheet that holds a page's content together. Put it first inside a
 * `relative isolate` element: it spreads a little past that element's edges.
 */
export function PageSheet() {
  return (
    <div
      aria-hidden="true"
      className="absolute -inset-x-4 -inset-y-5 -z-10 rounded-[36px] border border-white/90 bg-gradient-to-b from-white/50 to-white/65 shadow-[0_12px_48px_rgb(31_51_71/0.12),inset_0_1px_0_rgb(255_255_255/0.95)] xl:-inset-x-8"
    />
  );
}
