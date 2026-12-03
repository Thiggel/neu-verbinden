// Mounted anew on every navigation, unlike the layout, so that each page fades
// in. The wrapper takes the full height, since several pages fill the window.

export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-enter h-full">{children}</div>;
}
